import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { resetDatabase, userOf } from './setup';
import { boardDoc, decodeSync, encodeSync, readBoard, writeBoard, type Board } from '@/lib/board-doc';
import type { CardNode } from '@/lib/types';

// Imported after setup has pointed DATABASE_URL at the test database.
const { access, putBoard, syncBoard, rewriteBoard, fixCard, badSrc, MAX_MEMBERS } = await import('@/lib/boards');
const { invite, listMembers, setRole, removeMember, resetLink, openInvite, sharedWithMe } = await import('@/lib/members');
const { db, tx, usage, prefixOf, CARD_TEXT_CAP } = await import('@/lib/server');

const owner = userOf('owner@example.com'), ed = userOf('Editor@Example.com'), viewer = userOf('viewer@example.com'), stranger = userOf('stranger@example.com');
const card = (id: string, data: Partial<CardNode['data']> = {}): CardNode => ({ id, type: 'card', position: { x: 0, y: 0 }, data: { kind: 'note', title: id, ...data } });

const put = (user = owner, id = 'b1', board: Partial<Board> & { example?: boolean } = {}) =>
  putBoard(user, id, JSON.stringify({ id, name: 'Board', nodes: [card('a')], edges: [], ...board }));

/** A client as the browser runs it: a document plus the server's last known state. */
class Client {
  doc = new Y.Doc(); server: Uint8Array = new Uint8Array([0]);
  constructor(public user = owner, public id = 'b1') {}
  async sync() {
    const res = await syncBoard(this.user, this.id, encodeSync(Y.encodeStateVector(this.doc), Y.encodeStateAsUpdate(this.doc, this.server)));
    if (res.ok) { const r = decodeSync(new Uint8Array(await res.arrayBuffer())); Y.applyUpdate(this.doc, r.update, 'server'); this.server = r.sv; }
    return res;
  }
  edit(f: (b: Board) => Board) { const b = readBoard(this.doc); writeBoard(this.doc, f(b), b); }
  get board() { return readBoard(this.doc); }
}
const stored = async (id = 'b1') => (await (await db()).query('SELECT data, doc, size, preview FROM projects WHERE id = $1', [id])).rows[0];

beforeAll(resetDatabase);
beforeEach(async () => { await (await db()).query('TRUNCATE projects, project_members, images, image_refs, accounts, shares CASCADE'); });

describe('saving boards', () => {
  it('creates a board from JSON and keeps document and snapshot in step', async () => {
    expect((await put()).status).toBe(200);
    const row = await stored();
    expect(row.doc).toBeTruthy();
    expect(row.data.nodes.map((n: CardNode) => n.id)).toEqual(['a']);
    expect(readBoard(boardDoc(undefined, new Uint8Array(row.doc))).nodes.map((n) => n.id)).toEqual(['a']);
    expect(Number(row.size)).toBe(row.doc.length);
    expect(await usage(owner.id)).toBe(Number(row.size));
  });

  it('loads with an empty exchange and saves only the difference', async () => {
    await put();
    const c = new Client();
    expect((await c.sync()).status).toBe(200);
    expect(c.board.nodes.map((n) => n.id)).toEqual(['a']);
    c.edit((b) => ({ ...b, nodes: [...b.nodes, card('b')] }));
    const pending = Y.encodeStateAsUpdate(c.doc, c.server);
    expect(pending.length).toBeLessThan(200); // the new card, not the board
    await c.sync();
    expect((await stored()).data.nodes.map((n: CardNode) => n.id)).toEqual(['a', 'b']);
  });

  it('converts a board saved before documents on first open, once', async () => {
    await (await db()).query(`INSERT INTO projects (id, owner, data) VALUES ('old', $1, $2)`, [owner.id, { id: 'old', name: 'Old', nodes: [card('x')], edges: [] }]);
    const a = new Client(owner, 'old'), b = new Client(owner, 'old');
    await a.sync(); await b.sync();
    expect(a.board).toEqual(b.board);
    expect(a.board.name).toBe('Old');
    // Both clients got the same document, not two conversions that would duplicate on merge.
    a.edit((x) => ({ ...x, nodes: x.nodes.map((n) => ({ ...n, position: { x: 5, y: 5 } })) }));
    await a.sync(); await b.sync();
    expect(b.board.nodes).toHaveLength(1);
    expect(b.board.nodes[0].position).toEqual({ x: 5, y: 5 });
  });

  it('merges edits from two clients that saved without seeing each other', async () => {
    await put();
    const a = new Client(), b = new Client();
    await a.sync(); await b.sync();
    a.edit((x) => ({ ...x, nodes: x.nodes.map((n) => ({ ...n, data: { ...n.data, title: 'A' } })) }));
    b.edit((x) => ({ ...x, nodes: [...x.nodes, card('fromB')] }));
    await a.sync(); await b.sync(); await a.sync();
    expect(a.board).toEqual(b.board);
    expect(a.board.nodes.map((n) => [n.id, n.data.title])).toEqual([['a', 'A'], ['fromB', 'fromB']]);
    expect(readBoard(boardDoc(undefined, new Uint8Array((await stored()).doc)))).toEqual(a.board);
  });

  it('a whole-board save merges into the document instead of replacing it', async () => {
    await put();
    const c = new Client(); await c.sync();
    c.edit((x) => ({ ...x, nodes: [...x.nodes, card('live')] }));
    await c.sync();
    // An old client (or rename) sends the board it had, which lacks the new card: the card it never saw is removed,
    // as it was in what that client sent, but the document stays one history everyone can merge with.
    await put(owner, 'b1', { name: 'Renamed', nodes: [card('a'), card('live')] });
    await c.sync();
    expect(c.board.name).toBe('Renamed');
    expect(c.board.nodes.map((n) => n.id)).toEqual(['a', 'live']);
  });

  it('removes images from other addresses and sends the correction back', async () => {
    await put();
    const c = new Client(); await c.sync();
    const mine = `/api/images/${prefixOf(owner.id)}/00000000-0000-0000-0000-000000000000.png`;
    c.edit((x) => ({ ...x, nodes: [card('evil', { src: 'https://tracker.example/pixel.png', images: [{ src: mine }, { src: 'javascript:alert(1)' }] })] }));
    await c.sync();
    const n = c.board.nodes[0];
    expect(n.data.src).toBe('');
    expect(n.data.images).toEqual([{ src: mine }]);
    expect((await stored()).data.nodes[0].data.src).toBe('');
  });

  it('refuses whole-board saves with images from elsewhere', async () => {
    expect((await put(owner, 'b2', { nodes: [card('x', { src: 'https://x.example/a.png' })] })).status).toBe(400);
    expect((await put(owner, 'b2', { nodes: [card('x', { src: `/api/images/${prefixOf(ed.id)}/00000000-0000-0000-0000-000000000000.png` })] })).status).toBe(400);
    expect(await stored('b2')).toBeUndefined();
  });

  it('shortens a card past the text cap instead of refusing the save', async () => {
    await put();
    const c = new Client(); await c.sync();
    c.edit((x) => ({ ...x, nodes: [card('big', { summary: 'short', sections: [{ id: 's', type: 'text', title: 'T', text: 'x'.repeat(CARD_TEXT_CAP + 5000) }] })] }));
    expect((await c.sync()).status).toBe(200);
    const n = c.board.nodes[0];
    expect(JSON.stringify(n.data).length).toBeLessThanOrEqual(CARD_TEXT_CAP);
    expect(n.data.summary).toBe('short');
  });

  it('rejects malformed sync messages', async () => {
    await put();
    expect((await syncBoard(owner, 'b1', new Uint8Array([1, 2, 3]))).status).toBe(400);
    expect((await syncBoard(owner, 'b1', encodeSync(new Uint8Array([0]), new Uint8Array([9, 9, 9, 9])))).status).toBe(400);
    expect((await stored()).data.nodes).toHaveLength(1);
  });

  it('stops growth past the storage limit but always allows shrinking', async () => {
    process.env.STORAGE_LIMIT_MB = '';
    await put();
    // Pretend the account is full.
    await (await db()).query('UPDATE accounts SET used = used + $2 WHERE owner = $1', [owner.id, 600 * 1024 * 1024]);
    const c = new Client(); await c.sync();
    c.edit((x) => ({ ...x, nodes: [...x.nodes, card('more', { summary: 'y'.repeat(2000) })] }));
    expect((await c.sync()).status).toBe(413);
    c.edit((x) => ({ ...x, nodes: [] }));
    const fresh = new Client(); await fresh.sync();
    fresh.edit((x) => ({ ...x, nodes: [] }));
    expect((await fresh.sync()).status).toBe(200);
  });

  it('applies concurrent exchanges for one board in order', async () => {
    await put();
    const clients = Array.from({ length: 6 }, () => new Client());
    await Promise.all(clients.map((c) => c.sync()));
    clients.forEach((c, i) => c.edit((x) => ({ ...x, nodes: [...x.nodes, card(`c${i}`)] })));
    await Promise.all(clients.map((c) => c.sync()));
    await Promise.all(clients.map((c) => c.sync()));
    const ids = (b: Board) => b.nodes.map((n) => n.id).sort();
    expect(ids(clients[0].board)).toEqual(['a', 'c0', 'c1', 'c2', 'c3', 'c4', 'c5']);
    for (const c of clients) expect(ids(c.board)).toEqual(ids(clients[0].board));
  });

  it('rewrites boards on the server as a normal edit', async () => {
    await put();
    const c = new Client(); await c.sync();
    await tx((x) => rewriteBoard(x, 'b1', (b) => ({ ...b, nodes: [] })));
    await c.sync();
    expect(c.board.nodes).toEqual([]);
  });
});

describe('who may do what', () => {
  beforeEach(async () => { await put(); });

  it('only people on the board can open it; others get 404', async () => {
    expect(await access(await db(), 'b1', owner)).toMatchObject({ role: 'owner' });
    expect(await access(await db(), 'b1', stranger)).toBeNull();
    expect((await new Client(stranger).sync()).status).toBe(404);
    expect((await put(stranger, 'b1')).status).toBe(404);
  });

  it('invited editors read and write; viewers only read', async () => {
    await invite('b1', owner, [{ email: 'editor@example.com', role: 'editor' }, { email: viewer.email, role: 'viewer' }], 'https://app.test');
    const e = new Client(ed), v = new Client(viewer);
    expect((await e.sync()).headers.get('X-Role')).toBe('editor');
    expect((await v.sync()).headers.get('X-Role')).toBe('viewer');
    e.edit((x) => ({ ...x, nodes: [...x.nodes, card('byEditor')] }));
    expect((await e.sync()).status).toBe(200);
    await v.sync();
    expect(v.board.nodes.map((n) => n.id)).toContain('byEditor');
    v.edit((x) => ({ ...x, nodes: [] }));
    expect((await v.sync()).status).toBe(403);
    expect((await stored()).data.nodes).toHaveLength(2);
    // Members can't replace the board, share it or manage people.
    expect((await put(ed, 'b1')).status).toBe(404);
    await expect(invite('b1', ed, [{ email: 'x@example.com', role: 'editor' }], '')).rejects.toThrow('Not found');
    await expect(resetLink('b1', ed)).rejects.toThrow('Not found');
  });

  it('editor content is checked against the owner’s images, and counted as the owner’s storage', async () => {
    await invite('b1', owner, [{ email: ed.email, role: 'editor' }], '');
    const e = new Client(ed); await e.sync();
    const ownerImg = `/api/images/${prefixOf(owner.id)}/00000000-0000-0000-0000-000000000001.png`;
    const editorImg = `/api/images/${prefixOf(ed.id)}/00000000-0000-0000-0000-000000000002.png`;
    e.edit((x) => ({ ...x, nodes: [...x.nodes, card('i1', { src: ownerImg }), card('i2', { src: editorImg })] }));
    await e.sync();
    expect(e.board.nodes.find((n) => n.id === 'i1')!.data.src).toBe(ownerImg);
    expect(e.board.nodes.find((n) => n.id === 'i2')!.data.src).toBe('');
    expect(await usage(owner.id)).toBe(Number((await stored()).size));
    expect(await usage(ed.id)).toBe(0);
  });

  it('role changes and removal take effect on the next request', async () => {
    await invite('b1', owner, [{ email: ed.email, role: 'editor' }], '');
    const e = new Client(ed); await e.sync();
    await setRole('b1', owner, ed.email, 'viewer');
    e.edit((x) => ({ ...x, nodes: [] }));
    expect((await e.sync()).status).toBe(403);
    await removeMember('b1', owner, ed.email);
    expect((await new Client(ed).sync()).status).toBe(404);
  });

  it('deleting a board removes its members', async () => {
    await invite('b1', owner, [{ email: ed.email, role: 'editor' }], '');
    await (await db()).query('DELETE FROM projects WHERE id = $1', ['b1']);
    expect((await (await db()).query('SELECT count(*) FROM project_members')).rows[0].count).toBe('0');
  });
});

describe('invites', () => {
  beforeEach(async () => { await put(); });

  it('allows at most three people besides the owner', async () => {
    const people = ['a@x.io', 'b@x.io', 'c@x.io'].map((email) => ({ email, role: 'viewer' as const }));
    const r = await invite('b1', owner, people, 'https://app.test');
    expect(r.members).toHaveLength(MAX_MEMBERS);
    await expect(invite('b1', owner, [{ email: 'd@x.io', role: 'editor' }], '')).rejects.toThrow('up to 3 people');
    // Changing the role of someone already invited is not a new person.
    expect((await invite('b1', owner, [{ email: 'A@x.io', role: 'editor' }], '')).members.find((m) => m.email === 'a@x.io')!.role).toBe('editor');
    await removeMember('b1', owner, 'b@x.io');
    expect((await invite('b1', owner, [{ email: 'd@x.io', role: 'editor' }], '')).members).toHaveLength(3);
  });

  it('holds the limit when invites race', async () => {
    const results = await Promise.allSettled(['1', '2', '3', '4', '5'].map((n) => invite('b1', owner, [{ email: `p${n}@x.io`, role: 'viewer' }], '')));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    expect((await listMembers('b1', owner)).members).toHaveLength(3);
  });

  it('validates addresses and roles', async () => {
    await expect(invite('b1', owner, [{ email: 'not an email', role: 'editor' }], '')).rejects.toThrow('isn’t an email');
    await expect(invite('b1', owner, [{ email: 'a@x.io', role: 'admin' as 'editor' }], '')).rejects.toThrow('Can edit');
    await expect(invite('b1', owner, [{ email: 'OWNER@example.com', role: 'editor' }], '')).rejects.toThrow('That’s you');
    await expect(invite('b1', owner, [], '')).rejects.toThrow();
  });

  it('the link opens the board only for invited addresses', async () => {
    const { code } = await invite('b1', owner, [{ email: ed.email, role: 'editor' }], 'https://app.test');
    expect(code).toMatch(/^[\w-]{20,}$/);
    expect(await openInvite(code!, ed)).toEqual({ id: 'b1' });
    expect(await openInvite(code!, owner)).toEqual({ id: 'b1' });
    expect(await openInvite(code!, stranger)).toEqual({ error: 'not-invited' });
    expect(await openInvite('nonexistent-code-123', ed)).toEqual({ error: 'invalid' });
    expect((await listMembers('b1', owner)).members[0]).toMatchObject({ email: 'editor@example.com', joined: true });
  });

  it('a new link replaces the old one; invited people keep access', async () => {
    const { code } = await invite('b1', owner, [{ email: ed.email, role: 'editor' }], '');
    const fresh = await resetLink('b1', owner);
    expect(fresh.code).not.toBe(code);
    expect(await openInvite(code!, ed)).toEqual({ error: 'invalid' });
    expect(await openInvite(fresh.code!, ed)).toEqual({ id: 'b1' });
  });

  it('members see who else is on the board but not the link', async () => {
    await invite('b1', owner, [{ email: ed.email, role: 'editor' }, { email: viewer.email, role: 'viewer' }], '');
    const seen = await listMembers('b1', viewer);
    expect(seen.code).toBeNull();
    expect(seen.owner).toBe(owner.id);
    expect(seen.members.map((m) => m.email)).toEqual(['editor@example.com', 'viewer@example.com']);
    await expect(listMembers('b1', stranger)).rejects.toThrow('Not found');
  });

  it('lists boards shared with someone', async () => {
    await invite('b1', owner, [{ email: ed.email, role: 'editor' }], '');
    expect((await sharedWithMe(ed)).map((b) => [b.id, b.role, b.owner])).toEqual([['b1', 'editor', owner.id]]);
    expect(await sharedWithMe(stranger)).toEqual([]);
  });
});

describe('card checks', () => {
  const bad = badSrc('o@x.io');
  it('keeps acceptable cards as they are', () => {
    const d = { kind: 'note' as const, title: 't', src: '/examples/a.jpg', images: [{ src: 'data:image/png;base64,AAAA' }] };
    expect(fixCard(d, bad)).toBe(d);
  });
  it('drops path tricks and other owners’ images', () => {
    expect(fixCard({ kind: 'note', title: '', src: '/examples/../api/x' }, bad).src).toBe('');
    expect(fixCard({ kind: 'note', title: '', images: 'nope' as never }, bad).images).toBeUndefined();
  });
});
