import * as Y from 'yjs';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import isEqual from 'fast-deep-equal';
import type { Edge } from '@xyflow/react';
import type { CardData, CardNode, Section } from './types';

/**
 * A board is a Yjs document. Every client, the API and the live relay hold the same structure, so edits
 * from different people merge instead of overwriting each other.
 *
 *   meta:  name
 *   nodes: id → { type, x, y, w, h, data: { field → JSON value, sections → { '#order', <section id> → section } } }
 *   edges: id → { source, target, sourceHandle, targetHandle, label, data: { field → JSON value } }
 *
 * Fields merge one by one: two people changing different fields of the same card both keep their change,
 * and the later of two changes to the same field wins. Sections of a card merge one by one too, so two
 * people writing in different sections of one card don't lose each other's text.
 */

export type Board = { name?: string; nodes: CardNode[]; edges: Edge[] };
type YMap = Y.Map<unknown>;

export const nodesOf = (doc: Y.Doc) => doc.getMap<YMap>('nodes');
export const edgesOf = (doc: Y.Doc) => doc.getMap<YMap>('edges');
export const metaOf = (doc: Y.Doc) => doc.getMap<unknown>('meta');

const ORDER = '#order';
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const optNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const same = (a: unknown, b: unknown) => a === b || isEqual(a, b);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

// ── Reading ──────────────────────────────────────────────────────────────────────────────────────────

function readSections(m: YMap): Section[] {
  const order = m.get(ORDER);
  const ids = (Array.isArray(order) ? order : []).filter((id): id is string => typeof id === 'string' && isObj(m.get(id)));
  const seen = new Set(ids);
  // Sections added at the same time by two people: both are kept, the one missing from the order goes last.
  const extra = [...m.keys()].filter((k) => k !== ORDER && !seen.has(k) && isObj(m.get(k))).sort();
  return [...new Set([...ids, ...extra])].map((id) => ({ ...(m.get(id) as Section), id }));
}

function readData(m: unknown): Record<string, unknown> {
  if (!(m instanceof Y.Map)) return {};
  const out: Record<string, unknown> = {};
  m.forEach((v, k) => { if (v !== undefined) out[k] = v instanceof Y.Map ? readSections(v as YMap) : v; });
  return out;
}

export function readNode(id: string, m: YMap): CardNode {
  const data = readData(m.get('data')) as CardData;
  if (typeof data.kind !== 'string') data.kind = 'note';
  if (typeof data.title !== 'string') data.title = '';
  const n: CardNode = { id, type: 'card', position: { x: num(m.get('x')), y: num(m.get('y')) }, data };
  const w = optNum(m.get('w')), h = optNum(m.get('h'));
  if (w !== undefined) n.width = w;
  if (h !== undefined) n.height = h;
  return n;
}

export function readEdge(id: string, m: YMap): Edge {
  const e: Edge = { id, source: str(m.get('source')) ?? '', target: str(m.get('target')) ?? '' };
  const sh = m.get('sourceHandle'), th = m.get('targetHandle'), label = m.get('label');
  if (sh !== undefined) e.sourceHandle = sh as string | null;
  if (th !== undefined) e.targetHandle = th as string | null;
  if (label !== undefined) e.label = label as string;
  const data = readData(m.get('data'));
  if (Object.keys(data).length) e.data = data;
  return e;
}

/** Entries in their stacking order: by place when added, then by id. Map order itself differs between clients. */
function ordered(map: Y.Map<YMap>) {
  const list: [string, YMap, number][] = [];
  map.forEach((m, id) => { if (m instanceof Y.Map) list.push([id, m, num(m.get('z'))]); });
  return list.sort((a, b) => a[2] - b[2] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/** The board as plain objects, in the shape the editor and the JSON snapshot use. */
export function readBoard(doc: Y.Doc): Board {
  const nodes: CardNode[] = [], edges: Edge[] = [];
  for (const [id, m] of ordered(nodesOf(doc))) nodes.push(readNode(id, m));
  for (const [id, m] of ordered(edgesOf(doc))) edges.push(readEdge(id, m));
  const name = metaOf(doc).get('name');
  return { ...(typeof name === 'string' && { name }), nodes, edges };
}

// ── Writing ──────────────────────────────────────────────────────────────────────────────────────────

const setIf = (m: YMap, k: string, v: unknown) => {
  if (v === undefined) { if (m.has(k)) m.delete(k); }
  else if (!m.has(k) || !same(m.get(k), v)) m.set(k, v);
};

function writeSections(data: YMap, prev: Section[] | undefined, next: Section[]) {
  let m = data.get('sections');
  if (!(m instanceof Y.Map)) { m = new Y.Map(); data.set('sections', m); prev = undefined; }
  const sm = m as YMap;
  const before = new Map((prev ?? readSections(sm)).map((s) => [s.id, s]));
  const ids = next.map((s) => s.id);
  for (const s of next) {
    const old = before.get(s.id);
    if (old === s || (old && isEqual(old, s))) continue;
    const { id, ...rest } = s; void id;
    sm.set(s.id, clean(rest));
  }
  const keep = new Set(ids);
  for (const id of before.keys()) if (!keep.has(id)) sm.delete(id);
  for (const k of [...sm.keys()]) if (k !== ORDER && !keep.has(k) && !before.has(k)) sm.delete(k);
  setIf(sm, ORDER, ids);
}

/** JSON values only: drops undefined members, which Yjs would otherwise store. */
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v ?? null)) ?? undefined;

function writeData(m: YMap, prev: Record<string, unknown> | undefined, next: Record<string, unknown> | undefined) {
  let d = m.get('data');
  if (!(d instanceof Y.Map)) { d = new Y.Map(); m.set('data', d); prev = undefined; }
  const dm = d as YMap;
  const before = prev ?? readData(dm);
  const after = next ?? {};
  for (const k of Object.keys(after)) {
    const v = after[k];
    if (v === undefined) continue;
    if (before[k] === v && dm.has(k)) continue;
    if (k === 'sections' && Array.isArray(v)) { writeSections(dm, Array.isArray(before[k]) ? before[k] as Section[] : undefined, v as Section[]); continue; }
    if (dm.has(k) && !(dm.get(k) instanceof Y.Map) && isEqual(before[k], v)) continue;
    dm.set(k, clean(v));
  }
  for (const k of [...dm.keys()]) if (after[k] === undefined) dm.delete(k);
}

/** Writes one card that is already on the board. */
export function writeCard(doc: Y.Doc, prev: CardNode, next: CardNode, origin: unknown = null) {
  const m = nodesOf(doc).get(next.id);
  if (m instanceof Y.Map) doc.transact(() => writeNode(m, prev, next), origin);
}

function writeNode(m: YMap, prev: CardNode | undefined, n: CardNode) {
  setIf(m, 'type', n.type ?? 'card');
  setIf(m, 'x', n.position.x);
  setIf(m, 'y', n.position.y);
  setIf(m, 'w', optNum(n.width));
  setIf(m, 'h', optNum(n.height));
  if (!prev || prev.data !== n.data) writeData(m, prev?.data as Record<string, unknown> | undefined, n.data as Record<string, unknown>);
}

function writeEdge(m: YMap, prev: Edge | undefined, e: Edge) {
  setIf(m, 'source', e.source);
  setIf(m, 'target', e.target);
  setIf(m, 'sourceHandle', e.sourceHandle ?? undefined);
  setIf(m, 'targetHandle', e.targetHandle ?? undefined);
  setIf(m, 'label', e.label === undefined ? undefined : typeof e.label === 'string' ? e.label : String(e.label));
  if (!prev || prev.data !== e.data) writeData(m, prev?.data as Record<string, unknown> | undefined, e.data as Record<string, unknown> | undefined);
}

function diffList<T extends { id: string }>(map: Y.Map<YMap>, prev: readonly T[] | undefined, next: readonly T[], write: (m: YMap, p: T | undefined, x: T) => void) {
  // Same entries in the same order (a drag, typing, a selection): compare place by place, no lookups.
  if (prev && prev.length === next.length) {
    let i = 0;
    for (; i < next.length; i++) {
      const p = prev[i], x = next[i];
      if (p === x) continue;
      if (p.id !== x.id) break;
      const m = map.get(x.id);
      if (!(m instanceof Y.Map)) break;
      write(m, p, x);
    }
    if (i === next.length) return;
  }
  const before = prev ? new Map(prev.map((x) => [x.id, x])) : undefined;
  const ids = new Set<string>();
  next.forEach((x, index) => {
    ids.add(x.id);
    const p = before?.get(x.id);
    if (p === x) return; // unchanged object: nothing to compare
    let m = map.get(x.id);
    // New entries remember their place, so every client lists (and stacks) them in the same order.
    if (!(m instanceof Y.Map)) { m = new Y.Map(); map.set(x.id, m); m.set('z', index); write(m, undefined, x); return; }
    write(m, p, x);
  });
  if (before) { for (const id of before.keys()) if (!ids.has(id) && map.has(id)) map.delete(id); }
  else for (const id of [...map.keys()]) if (!ids.has(id)) map.delete(id);
}

/**
 * Writes the difference between two versions of the board into the document. Pass the previous version
 * the editor had: unchanged cards are skipped by identity, so a drag of one card among 10,000 touches one
 * entry. Without `prev` the document itself is compared, which is slower but always correct (saves of a
 * whole board, imports, first conversion of an old board).
 */
export function writeBoard(doc: Y.Doc, next: Board, prev?: Board, origin: unknown = null) {
  doc.transact(() => {
    if (next.name !== undefined && metaOf(doc).get('name') !== next.name) metaOf(doc).set('name', next.name);
    diffList(nodesOf(doc), prev?.nodes, next.nodes, writeNode);
    diffList(edgesOf(doc), prev?.edges, next.edges, writeEdge);
  }, origin);
}

/** A new document holding the board. */
export function boardDoc(b?: Board, update?: Uint8Array | null) {
  const doc = new Y.Doc();
  if (update?.length) Y.applyUpdate(doc, update);
  else if (b) writeBoard(doc, b);
  return doc;
}

/** Which cards and lines a transaction touched, so the editor updates only those. */
export function changedIds(events: Y.YEvent<YMap>[], root: Y.Map<YMap>) {
  const ids = new Set<string>();
  for (const ev of events) {
    if (ev.target === root) ev.changes.keys.forEach((_, k) => ids.add(k));
    else if (typeof ev.path[0] === 'string') ids.add(ev.path[0]);
  }
  return ids;
}

// ── Sync messages over HTTP ──────────────────────────────────────────────────────────────────────────

/** Request and reply body of the sync endpoint: a state vector and an update. */
export function encodeSync(sv: Uint8Array, update: Uint8Array) {
  const e = encoding.createEncoder();
  encoding.writeVarUint8Array(e, sv);
  encoding.writeVarUint8Array(e, update);
  return encoding.toUint8Array(e);
}
export function decodeSync(b: Uint8Array) {
  const d = decoding.createDecoder(b);
  return { sv: decoding.readVarUint8Array(d), update: decoding.readVarUint8Array(d) };
}

/**
 * One sync exchange, the same on the server and in the browser's own storage: applies what the client sent,
 * lets `check` correct the result, and replies with everything the client lacks.
 */
export function syncExchange(stored: Uint8Array | null, legacy: () => Board, req: { sv: Uint8Array; update: Uint8Array },
  check?: (doc: Y.Doc, touched: { nodes: Set<string>; edges: Set<string> }) => void) {
  const doc = boardDoc(stored ? undefined : legacy(), stored);
  let changed = !stored, clientChanged = false;
  const mark = () => { changed = true; };
  doc.on('update', mark);
  const touched = { nodes: new Set<string>(), edges: new Set<string>() };
  const onNodes = (ev: Y.YEvent<YMap>[]) => changedIds(ev, nodesOf(doc)).forEach((id) => touched.nodes.add(id));
  const onEdges = (ev: Y.YEvent<YMap>[]) => changedIds(ev, edgesOf(doc)).forEach((id) => touched.edges.add(id));
  nodesOf(doc).observeDeep(onNodes); edgesOf(doc).observeDeep(onEdges);
  if (req.update.length) {
    const seen = () => { clientChanged = true; };
    doc.on('update', seen);
    Y.applyUpdate(doc, req.update, 'client');
    doc.off('update', seen);
  }
  nodesOf(doc).unobserveDeep(onNodes); edgesOf(doc).unobserveDeep(onEdges);
  if (check && (touched.nodes.size || touched.edges.size)) check(doc, touched);
  doc.off('update', mark);
  return { doc, changed, clientChanged, reply: encodeSync(Y.encodeStateVector(doc), Y.encodeStateAsUpdate(doc, req.sv)) };
}

export const equalBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
