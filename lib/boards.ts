import * as Y from 'yjs';
import { NextResponse } from 'next/server';
import type { PoolClient } from 'pg';
import type { User } from '@/auth';
import { planFor } from './billing';
import { boardDoc, decodeSync, nodesOf, readBoard, readNode, syncExchange, writeBoard, writeCard, type Board } from './board-doc';
import { previewOf } from './preview';
import { CARD_TEXT_CAP, TEXT_ALLOWANCE, prefixOf, storageFull, syncImageRefs, tx, usage } from './server';
import { imageSrcs, type CardData, type CardNode } from './types';

/**
 * Who may do what with a board, and how a board is read and written on the server. Every route that
 * touches a board's content goes through here, so the rules live in one place.
 *
 *   owner:  everything, including inviting people, sharing and deleting
 *   editor: reads and edits the content; images they add are stored and counted as the owner's
 *   viewer: reads only
 */
export type Role = 'owner' | 'editor' | 'viewer';
export const MAX_MEMBERS = 3;
export const PROJECT_CAP = 20 * 1024 * 1024; // one document; images live in the bucket, so this is a lot of text

export const emailKey = (email: string) => email.trim().toLowerCase();
export const canEdit = (role: Role | null | undefined): role is 'owner' | 'editor' => role === 'owner' || role === 'editor';

type Access = { owner: string; role: Role; example: boolean; size: number };
const roleOf = (user: User, row: { owner: string; role: string | null }): Role | null =>
  row.owner === user.id ? 'owner' : row.role === 'editor' || row.role === 'viewer' ? row.role : null;

/** The signed-in person's role on a board, or null when they have none (callers answer 404, never 403, so boards can't be probed). */
export async function access(c: Pick<PoolClient, 'query'>, id: string, user: User, lock = false): Promise<Access | null> {
  const { rows } = await c.query(
    `SELECT p.owner, p.example, p.size, m.role FROM projects p LEFT JOIN project_members m ON m.project_id = p.id AND m.email = $2
     WHERE p.id = $1${lock ? ' FOR UPDATE OF p' : ''}`, [id, emailKey(user.email)]);
  const role = rows[0] && roleOf(user, rows[0]);
  return role ? { owner: rows[0].owner, role, example: rows[0].example, size: Number(rows[0].size) } : null;
}

// ── What a board may contain ─────────────────────────────────────────────────────────────────────────

// Images may only be the owner's uploads, the bundled examples, or inline image data. Anything else
// (e.g. an outside URL) would make people viewing a shared board load it and reveal their address to that server.
const SAFE_SRC = /^(\/api\/images\/[0-9a-f]{24}\/[0-9a-f-]{36}(\.(jpe?g|png|webp|gif))?|\/(examples|sample)\/[\w./-]+|data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+)$/;
export const badSrc = (owner: string) => {
  const mine = `/api/images/${prefixOf(owner)}/`;
  return (src: unknown) => src != null && src !== '' && (typeof src !== 'string' || !SAFE_SRC.test(src) || src.includes('..') || (src.startsWith('/api/images/') && !src.startsWith(mine)));
};

/** The card made acceptable: images from elsewhere removed, text shortened to the per-card cap. Returns the same object when it already is. */
export function fixCard(d: CardData, bad: (src: unknown) => boolean): CardData {
  let out = d;
  const edit = () => (out === d ? (out = { ...d }) : out);
  if (bad(d.src)) edit().src = '';
  if (d.images !== undefined) {
    const list = Array.isArray(d.images) ? d.images.filter((i) => i && typeof i === 'object' && typeof i.src === 'string' && !bad(i.src)) : [];
    if (!Array.isArray(d.images) || list.length !== d.images.length) edit().images = list.length ? list : undefined;
  }
  let over = JSON.stringify(out).length - CARD_TEXT_CAP;
  if (over > 0) {
    // Cut the longest texts first, which is almost always the one just pasted.
    const c = edit();
    c.sections = c.sections?.map((s) => ({ ...s }));
    const texts: [get: () => string, set: (v: string) => void][] = [
      ...(['summary', 'excerpt', 'title'] as const).filter((k) => typeof c[k] === 'string').map((k) => [() => c[k] as string, (v: string) => { c[k] = v; }] as [() => string, (v: string) => void]),
      ...(c.sections ?? []).filter((s) => typeof s.text === 'string').map((s) => [() => s.text!, (v: string) => { s.text = v; }] as [() => string, (v: string) => void]),
    ];
    for (const [get, set] of texts.sort((a, b) => b[0]().length - a[0]().length)) {
      if (over <= 0) break;
      const v = get(), cut = Math.min(v.length, over + 16);
      set(v.slice(0, v.length - cut));
      over = JSON.stringify(c).length - CARD_TEXT_CAP;
    }
    if (over > 0) return { kind: c.kind, title: '' }; // only structure left (thousands of tags, say): keep the card, empty
  }
  return out;
}

/** Corrects the cards a client just wrote, in a transaction the client receives back. */
export const corrector = (owner: string) => {
  const bad = badSrc(owner);
  return (doc: Y.Doc, touched: { nodes: Set<string> }) => {
    const nodes = nodesOf(doc);
    for (const id of touched.nodes) {
      const m = nodes.get(id);
      if (!(m instanceof Y.Map)) continue;
      const n = readNode(id, m);
      const data = fixCard(n.data, bad);
      if (data !== n.data) writeCard(doc, n, { ...n, data }, 'server');
    }
  };
};

// ── Reading and writing ──────────────────────────────────────────────────────────────────────────────

const legacyBoard = (data: { name?: string; nodes?: CardNode[]; edges?: Board['edges'] } | null): Board =>
  ({ name: data?.name ?? '', nodes: Array.isArray(data?.nodes) ? data.nodes : [], edges: Array.isArray(data?.edges) ? data.edges : [] });

/** Writes the document and the snapshot derived from it, after checking the owner's storage. Returns a response to send instead when it can't. */
async function store(c: PoolClient, id: string, a: Access, doc: Y.Doc): Promise<Response | null> {
  const bytes = Y.encodeStateAsUpdate(doc);
  if (bytes.length > PROJECT_CAP) return NextResponse.json({ error: 'This project is too large to save. Split it into more projects.' }, { status: 413 });
  // Saves that keep or shrink the board always succeed; growth must fit the owner's plan plus the text allowance.
  if (bytes.length > a.size) {
    const { limit } = await planFor(a.owner, c);
    if ((await usage(a.owner, c)) - a.size + bytes.length > limit + TEXT_ALLOWANCE) return storageFull();
  }
  const b = readBoard(doc);
  const data = { id, name: b.name ?? '', ...(a.example && { example: true }), nodes: b.nodes, edges: b.edges };
  await c.query('UPDATE projects SET doc = $2, data = $3, preview = $4, updated_at = now() WHERE id = $1', [id, Buffer.from(bytes), data, previewOf(b.nodes, b.edges)]);
  await syncImageRefs(c, id, a.owner, b.nodes.flatMap((n) => imageSrcs(n.data)));
  return null;
}

/**
 * Changes a board on the server's own behalf (e.g. removing deleted images), as a normal edit of its document,
 * so people who have it open receive the change. Never refused for storage: it only shrinks boards.
 */
export async function rewriteBoard(c: PoolClient, id: string, change: (b: Board) => Board) {
  const row = (await c.query('SELECT owner, example, size, doc, CASE WHEN doc IS NULL THEN data END AS data FROM projects WHERE id = $1 FOR UPDATE', [id])).rows[0];
  if (!row) return;
  const doc = boardDoc(row.doc ? undefined : legacyBoard(row.data), row.doc ? new Uint8Array(row.doc) : null);
  const before = readBoard(doc);
  writeBoard(doc, change(before), before, 'server');
  await store(c, id, { owner: row.owner, role: 'owner', example: row.example, size: Number.MAX_SAFE_INTEGER }, doc);
}

const binary = (body: Uint8Array, role: Role) => new Response(body as BodyInit, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Role': role } });

/**
 * One sync exchange: the client sends its state vector and what it has that the server may lack; the server
 * applies it, corrects it, stores the result and replies with everything the client lacks. Loading a board
 * is the same exchange with nothing to send.
 */
export async function syncBoard(user: User, id: string, body: Uint8Array): Promise<Response> {
  if (body.length > PROJECT_CAP) return NextResponse.json({ error: 'This change is too large to save.' }, { status: 413 });
  let req: { sv: Uint8Array; update: Uint8Array };
  try { req = decodeSync(body); } catch { return NextResponse.json({ error: 'Invalid sync message' }, { status: 400 }); }
  return tx(async (c) => {
    const a = await access(c, id, user, true); // locks the row, so exchanges for one board apply in order
    if (!a) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const row = (await c.query('SELECT doc, CASE WHEN doc IS NULL THEN data END AS data FROM projects WHERE id = $1', [id])).rows[0];
    let res: ReturnType<typeof syncExchange>;
    try { res = syncExchange(row.doc ? new Uint8Array(row.doc) : null, () => legacyBoard(row.data), req, canEdit(a.role) ? corrector(a.owner) : undefined); }
    catch { return NextResponse.json({ error: 'Invalid sync message' }, { status: 400 }); }
    if (res.clientChanged && !canEdit(a.role)) return NextResponse.json({ error: 'You can view this board but not edit it.' }, { status: 403 });
    if (res.changed) { const stop = await store(c, id, a, res.doc); if (stop) return stop; }
    return binary(res.reply, a.role);
  });
}

/**
 * Saves a whole board sent as JSON: used to create boards (new, imported, examples) and by older clients.
 * Merged into the document as the difference from what is there, so it never discards other people's edits
 * to cards it didn't change.
 */
export async function putBoard(user: User, id: string, body: string): Promise<Response> {
  if (body.length > PROJECT_CAP) return NextResponse.json({ error: 'This project is too large to save. Split it into more projects.' }, { status: 413 });
  let data: { id?: string; name?: string; example?: boolean; nodes?: CardNode[]; edges?: Board['edges'] };
  try { data = JSON.parse(body); } catch { return NextResponse.json({ error: 'Invalid project' }, { status: 400 }); }
  if (data?.id !== id || !Array.isArray(data.nodes) || !Array.isArray(data.edges) || data.nodes.some((n) => !n || typeof n.id !== 'string' || !n.data || !n.position))
    return NextResponse.json({ error: 'Invalid project' }, { status: 400 });
  const bad = badSrc(user.id);
  if (data.nodes.some((n) => n.data.images !== undefined && !Array.isArray(n.data.images)) || data.nodes.some((n) => [n.data.src, ...(n.data.images ?? []).map((i) => i?.src)].some(bad)))
    return NextResponse.json({ error: 'A card has an image from an address that isn’t allowed.' }, { status: 400 });
  if (data.nodes.some((n) => JSON.stringify(n).length > CARD_TEXT_CAP)) return NextResponse.json({ error: 'A card can hold up to 100 KB of text. Split it into more cards.' }, { status: 413 });
  return tx(async (c) => {
    const existing = (await c.query('SELECT owner, doc, CASE WHEN doc IS NULL THEN data END AS data FROM projects WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (existing && existing.owner !== user.id) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (!existing) await c.query('INSERT INTO projects (id, owner, data) VALUES ($1, $2, $3)', [id, user.id, { id, name: '', nodes: [], edges: [] }]);
    const doc = boardDoc(existing && !existing.doc ? legacyBoard(existing.data) : undefined, existing?.doc ? new Uint8Array(existing.doc) : null);
    writeBoard(doc, { name: data.name ?? '', nodes: data.nodes!, edges: data.edges! });
    const a = await access(c, id, user);
    const stop = await store(c, id, { ...a!, example: !!data.example }, doc);
    if (stop) throw Object.assign(new Error('stop'), { response: stop }); // undo the insert of a new board too
    return NextResponse.json({ ok: true });
  }).catch((e) => { if (e?.response) return e.response as Response; throw e; });
}
