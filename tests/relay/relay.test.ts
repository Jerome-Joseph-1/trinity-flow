import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import * as awarenessProtocol from 'y-protocols/awareness';
import { startLiveServer } from '@/live/node';
import { signToken, type Claims } from '@/live/token';
import { MSG_AWARENESS, MSG_SYNC, SYNC_STEP1, SYNC_UPDATE, colorFor } from '@/live/protocol';
import { boardDoc, readBoard, syncExchange, writeBoard } from '@/lib/board-doc';
import { BoardSession } from '@/lib/board-session';
import { useBoard } from '@/lib/store';

/**
 * The relay's rules, checked against both entry points: the Node server (self-hosting) and the Cloudflare
 * worker running in workerd. Both must pass the same tests.
 */
const SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
process.env.NO_PROXY = '127.0.0.1,localhost';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => boolean, ms = 3000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error('timed out'); await sleep(10); } };

type Target = { name: string; base: string; stop: () => Promise<void> };
const targets: Target[] = [];

beforeAll(async () => {
  const node = await startLiveServer({ port: 0, secret: SECRET, host: '127.0.0.1' });
  targets.push({ name: 'node', base: `127.0.0.1:${node.port}`, stop: node.close });
  if (process.env.SKIP_WORKERD !== '1') {
    const { unstable_startWorker } = await import('wrangler');
    const worker = await unstable_startWorker({
      config: 'live/wrangler.toml',
      bindings: { LIVE_SECRET: { type: 'plain_text', value: SECRET } },
      dev: { server: { hostname: '127.0.0.1', port: 0 }, inspector: false, logLevel: 'warn' },
    });
    const url = await worker.url;
    targets.push({ name: 'workerd', base: url.host, stop: () => worker.dispose() });
  }
}, 120_000);
afterAll(async () => { for (const t of targets) await t.stop(); });

const ticket = (room: string, e: string, r: Claims['r'] = 'editor', ttl = 300, secret = SECRET) => signToken(secret, { p: room, e, n: e.split('@')[0], r }, ttl);

/** A raw connection that records what it receives. */
async function connect(t: Target, room: string, token: string) {
  const ws = new WebSocket(`ws://${t.base}/rooms/${room}?token=${encodeURIComponent(token)}`);
  ws.binaryType = 'arraybuffer';
  const got: Uint8Array[] = [];
  let closed: { code: number } | null = null;
  ws.onmessage = (e) => got.push(new Uint8Array(e.data as ArrayBuffer));
  ws.onclose = (e) => { closed = { code: e.code }; };
  const opened = await new Promise<boolean>((resolve) => { ws.onopen = () => resolve(true); ws.onerror = () => resolve(false); });
  return { ws, got, opened, closed: () => closed, send: (b: Uint8Array) => ws.send(b) };
}
const syncMsg = (step: number, payload: Uint8Array) => { const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_SYNC); encoding.writeVarUint(e, step); encoding.writeVarUint8Array(e, payload); return encoding.toUint8Array(e); };
const awarenessMsg = (client: number, clock: number, state: unknown) => {
  const u = encoding.createEncoder();
  encoding.writeVarUint(u, 1); encoding.writeVarUint(u, client); encoding.writeVarUint(u, clock); encoding.writeVarString(u, JSON.stringify(state));
  const e = encoding.createEncoder(); encoding.writeVarUint(e, MSG_AWARENESS); encoding.writeVarUint8Array(e, encoding.toUint8Array(u)); return encoding.toUint8Array(e);
};
const readAwareness = (b: Uint8Array) => {
  const d = decoding.createDecoder(b);
  if (decoding.readVarUint(d) !== MSG_AWARENESS) return null;
  const u = decoding.createDecoder(decoding.readVarUint8Array(d));
  const n = decoding.readVarUint(u), out: { client: number; clock: number; state: { user?: { email: string; name: string; color: string } } | null }[] = [];
  for (let i = 0; i < n; i++) out.push({ client: decoding.readVarUint(u), clock: decoding.readVarUint(u), state: JSON.parse(decoding.readVarString(u)) });
  return out;
};
let roomN = 0;
const room = () => `room-${process.pid}-${++roomN}`;

describe.each(['node', 'workerd'])('relay on %s', (name) => {
  const t = () => targets.find((x) => x.name === name)!;
  const skip = () => !t();

  it('refuses connections without a valid ticket for this room', async () => {
    if (skip()) return;
    const r = room();
    expect((await connect(t(), r, 'garbage')).opened).toBe(false);
    expect((await connect(t(), r, await ticket('other-room', 'a@x.io'))).opened).toBe(false);
    expect((await connect(t(), r, await ticket(r, 'a@x.io', 'editor', -10))).opened).toBe(false);
    expect((await connect(t(), r, await ticket(r, 'a@x.io', 'editor', 300, 'wrong-secret-wrong-secret-wrong-secret'))).opened).toBe(false);
    const ok = await connect(t(), r, await ticket(r, 'a@x.io'));
    expect(ok.opened).toBe(true);
    ok.ws.close();
  });

  it('passes edits between editors, not back to the sender, and not between rooms', async () => {
    if (skip()) return;
    const r = room();
    const a = await connect(t(), r, await ticket(r, 'a@x.io')), b = await connect(t(), r, await ticket(r, 'b@x.io'));
    const other = await connect(t(), room(), await ticket(`room-${process.pid}-${roomN}`, 'c@x.io'));
    const msg = syncMsg(SYNC_UPDATE, new Uint8Array([1, 2, 3]));
    a.send(msg);
    await until(() => b.got.length > 0);
    await sleep(100);
    expect(b.got[0]).toEqual(msg);
    expect(a.got).toHaveLength(0);
    expect(other.got).toHaveLength(0);
    [a, b, other].forEach((c) => c.ws.close());
  });

  it('drops viewers’ edits but passes their requests', async () => {
    if (skip()) return;
    const r = room();
    const v = await connect(t(), r, await ticket(r, 'v@x.io', 'viewer')), e = await connect(t(), r, await ticket(r, 'e@x.io'));
    v.send(syncMsg(SYNC_UPDATE, new Uint8Array([9])));
    v.send(syncMsg(1, new Uint8Array([9])));
    v.send(syncMsg(SYNC_STEP1, new Uint8Array([0])));
    await until(() => e.got.length > 0);
    await sleep(150);
    expect(e.got).toHaveLength(1);
    expect(e.got[0][1]).toBe(SYNC_STEP1);
    v.ws.close(); e.ws.close();
  });

  it('stamps presence with the name from the ticket, never what the client claims', async () => {
    if (skip()) return;
    const r = room();
    const a = await connect(t(), r, await ticket(r, 'alice@x.io')), b = await connect(t(), r, await ticket(r, 'bob@x.io'));
    a.send(awarenessMsg(111, 1, { cursor: { x: 1, y: 2 }, user: { name: 'Mallory', email: 'boss@x.io', color: '#000' } }));
    await until(() => b.got.length > 0);
    const [entry] = readAwareness(b.got[0])!;
    expect(entry.client).toBe(111);
    expect(entry.state).toMatchObject({ cursor: { x: 1, y: 2 }, user: { email: 'alice@x.io', name: 'alice', color: colorFor('alice@x.io') } });
    a.ws.close(); b.ws.close();
  });

  it('keeps a presence id with the connection that used it first', async () => {
    if (skip()) return;
    const r = room();
    const a = await connect(t(), r, await ticket(r, 'alice@x.io')), b = await connect(t(), r, await ticket(r, 'bob@x.io'));
    const c = await connect(t(), r, await ticket(r, 'carol@x.io'));
    a.send(awarenessMsg(7, 1, { cursor: null }));
    await until(() => c.got.length > 0);
    b.send(awarenessMsg(7, 2, null)); // bob tries to remove alice's cursor
    await sleep(200);
    expect(c.got).toHaveLength(1);
    [a, b, c].forEach((x) => x.ws.close());
  });

  it('removes someone’s cursor as soon as they leave', async () => {
    if (skip()) return;
    const r = room();
    const a = await connect(t(), r, await ticket(r, 'alice@x.io')), b = await connect(t(), r, await ticket(r, 'bob@x.io'));
    a.send(awarenessMsg(5, 3, { cursor: { x: 0, y: 0 } }));
    await until(() => b.got.length > 0);
    a.ws.close();
    await until(() => b.got.length > 1);
    expect(readAwareness(b.got[1])).toEqual([{ client: 5, clock: 4, state: null }]);
    b.ws.close();
  });

  it('closes the connections of someone whose access changed, only with the secret', async () => {
    if (skip()) return;
    const r = room();
    const a = await connect(t(), r, await ticket(r, 'alice@x.io')), b = await connect(t(), r, await ticket(r, 'bob@x.io'));
    const kick = (auth: string) => fetch(`http://${t().base}/rooms/${r}/kick`, { method: 'POST', headers: { Authorization: `Bearer ${auth}` }, body: JSON.stringify({ email: 'bob@x.io' }) });
    expect((await kick('nope')).status).toBe(403);
    expect((await kick(SECRET)).status).toBe(200);
    await until(() => b.closed() !== null, 15000); // workerd finishes the close handshake slower than Node
    expect(b.closed()!.code).toBe(4401);
    await sleep(100);
    expect(a.closed()).toBeNull();
    a.ws.close();
  });

  it('two browser sessions edit one board live and both save through the API', async () => {
    if (skip()) return;
    const r = room();
    // The API, in memory: the same exchange the server runs.
    let stored: Uint8Array | null = Y.encodeStateAsUpdate(boardDoc({ name: 'B', nodes: [{ id: 'a', type: 'card', position: { x: 0, y: 0 }, data: { kind: 'note', title: 'a' } }], edges: [] }));
    let saves = 0;
    const api = (email: string) => ({
      sync: async (body: Uint8Array) => {
        const { decodeSync } = await import('@/lib/board-doc');
        const res = syncExchange(stored, () => ({ nodes: [], edges: [] }), decodeSync(body));
        if (res.changed) { stored = Y.encodeStateAsUpdate(res.doc); saves++; }
        return res.reply;
      },
      ticket: async () => ({ url: `ws://${t().base}/rooms/${r}`, token: await ticket(r, email) }),
    });
    const alice = new BoardSession(api('alice@x.io')), bob = new BoardSession(api('bob@x.io'));
    await alice.open(); await bob.open();
    await alice.connect(); await bob.connect();
    await until(() => alice.live === 'on' && bob.live === 'on');
    // Bob's view of the board is a plain store, as the editor's is.
    const bobStore = { s: { nodes: readBoard(bob.doc).nodes, edges: [] as never[] } as { nodes: ReturnType<typeof readBoard>['nodes']; edges: never[] }, l: new Set<(s: never) => void>(),
      getState() { return this.s; }, setState(x: never) { this.s = x; this.l.forEach((f) => f(x)); }, subscribe(f: (s: never) => void) { this.l.add(f); return () => this.l.delete(f); } };
    bob.bind(bobStore as never);
    // Alice edits through the real editor store.
    alice.bind(useBoard);
    useBoard.getState().updateNode('a', { title: 'typed by alice' });
    await until(() => bobStore.s.nodes[0]?.data.title === 'typed by alice', 2000);
    // Bob moves the card; Alice sees it.
    bobStore.setState({ ...bobStore.s, nodes: bobStore.s.nodes.map((n) => ({ ...n, position: { x: 300, y: 40 } })) } as never);
    await until(() => useBoard.getState().nodes[0]?.position.x === 300, 2000);
    // Presence: each sees the other's cursor, with the name from the ticket.
    alice.setPresence({ cursor: { x: 5, y: 6 } });
    await until(() => bob.peers().some((p) => p.user.email === 'alice@x.io' && p.cursor?.x === 5));
    await alice.flush(); await bob.flush();
    expect(saves).toBeGreaterThan(0);
    const saved = readBoard(boardDoc(undefined, stored));
    expect(saved.nodes[0]).toMatchObject({ position: { x: 300, y: 40 }, data: { title: 'typed by alice' } });
    // Undo is per person: Alice's undo takes back her typing, not Bob's move.
    alice.undo.undo();
    await until(() => bobStore.s.nodes[0]?.data.title === 'a', 2000);
    expect(bobStore.s.nodes[0].position.x).toBe(300);
    await alice.close(); await bob.close();
    await until(() => true);
    expect(readBoard(boardDoc(undefined, stored)).nodes[0].data.title).toBe('a');
  });
});
