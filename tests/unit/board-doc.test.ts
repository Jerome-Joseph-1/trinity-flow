import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import type { Edge } from '@xyflow/react';
import { boardDoc, decodeSync, encodeSync, readBoard, syncExchange, writeBoard, type Board } from '@/lib/board-doc';
import type { CardNode } from '@/lib/types';

const card = (id: string, x = 0, y = 0, data: Partial<CardNode['data']> = {}): CardNode =>
  ({ id, type: 'card', position: { x, y }, data: { kind: 'note', title: id, ...data } });
const edge = (id: string, source: string, target: string, extra: Partial<Edge> = {}): Edge => ({ id, source, target, ...extra });

/** Two documents exchanging everything, as two browsers would through the relay. */
function sync(...docs: Y.Doc[]) {
  for (const a of docs) for (const b of docs) if (a !== b) Y.applyUpdate(b, Y.encodeStateAsUpdate(a, Y.encodeStateVector(b)));
}
const fork = (doc: Y.Doc) => boardDoc(undefined, Y.encodeStateAsUpdate(doc));
const byId = (b: Board) => ({ ...b, nodes: [...b.nodes].sort((p, q) => p.id.localeCompare(q.id)), edges: [...b.edges].sort((p, q) => p.id.localeCompare(q.id)) });

describe('board document', () => {
  const board: Board = {
    name: 'Case',
    nodes: [
      card('a', 10, 20, { summary: 's', tags: ['x', 'y'], color: 'red', frame: { x: 1, y: 2, zoom: 3 } }),
      { ...card('b', 30.5, -4), width: 300, height: 120 },
      card('c', 0, 0, { sections: [{ id: 's1', type: 'text', title: 'One', text: 'hello' }, { id: 's2', type: 'checklist', title: 'Two', items: [{ id: 'i', text: 't', done: true }] }] }),
    ],
    edges: [edge('e1', 'a', 'b', { label: 'supports', sourceHandle: 'r', targetHandle: 'l', data: { color: 'blue' } }), edge('e2', 'b', 'c')],
  };

  it('round-trips a board exactly', () => {
    expect(byId(readBoard(boardDoc(board)))).toEqual(byId(board));
  });

  it('survives encoding to bytes and back', () => {
    const bytes = Y.encodeStateAsUpdate(boardDoc(board));
    expect(byId(readBoard(boardDoc(undefined, bytes)))).toEqual(byId(board));
  });

  it('writes only what changed', () => {
    const doc = boardDoc(board);
    const updates: Uint8Array[] = [];
    doc.on('update', (u: Uint8Array) => updates.push(u));
    const prev = readBoard(doc);
    const next = { ...prev, nodes: prev.nodes.map((n) => (n.id === 'a' ? { ...n, position: { x: 99, y: 20 } } : n)) };
    writeBoard(doc, next, prev);
    expect(updates).toHaveLength(1);
    expect(updates[0].length).toBeLessThan(40); // one number, not the card
    writeBoard(doc, next, next);
    expect(updates).toHaveLength(1); // nothing changed, nothing written
    writeBoard(doc, next); // full comparison against the document finds nothing either
    expect(updates).toHaveLength(1);
  });

  it('removes deleted fields, cards and lines', () => {
    const doc = boardDoc(board);
    const next: Board = { name: 'Case', nodes: [card('a', 10, 20)], edges: [] };
    writeBoard(doc, next);
    expect(readBoard(doc)).toEqual(next);
  });

  it('merges different fields of one card edited at the same time', () => {
    const a = boardDoc(board), b = fork(a);
    const ba = readBoard(a), bb = readBoard(b);
    writeBoard(a, { ...ba, nodes: ba.nodes.map((n) => (n.id === 'a' ? { ...n, data: { ...n.data, title: 'From A' } } : n)) }, ba);
    writeBoard(b, { ...bb, nodes: bb.nodes.map((n) => (n.id === 'a' ? { ...n, position: { x: 500, y: 500 }, data: { ...n.data, color: 'green' } } : n)) }, bb);
    sync(a, b);
    const n = readBoard(a).nodes.find((x) => x.id === 'a')!;
    expect(n.data.title).toBe('From A');
    expect(n.data.color).toBe('green');
    expect(n.position).toEqual({ x: 500, y: 500 });
    expect(readBoard(a)).toEqual(readBoard(b));
  });

  it('merges different sections of one card', () => {
    const a = boardDoc(board), b = fork(a);
    const edit = (doc: Y.Doc, f: (n: CardNode) => CardNode) => { const p = readBoard(doc); writeBoard(doc, { ...p, nodes: p.nodes.map((n) => (n.id === 'c' ? f(n) : n)) }, p); };
    edit(a, (n) => ({ ...n, data: { ...n.data, sections: n.data.sections!.map((s) => (s.id === 's1' ? { ...s, text: 'typed by A' } : s)) } }));
    edit(b, (n) => ({ ...n, data: { ...n.data, sections: n.data.sections!.map((s) => (s.id === 's2' ? { ...s, title: 'renamed by B' } : s)) } }));
    sync(a, b);
    const s = readBoard(b).nodes.find((x) => x.id === 'c')!.data.sections!;
    expect(s.map((x) => [x.id, x.title, x.text])).toEqual([['s1', 'One', 'typed by A'], ['s2', 'renamed by B', undefined]]);
  });

  it('keeps sections two people add at the same time', () => {
    const a = boardDoc(board), b = fork(a);
    const add = (doc: Y.Doc, id: string) => { const p = readBoard(doc); writeBoard(doc, { ...p, nodes: p.nodes.map((n) => (n.id === 'c' ? { ...n, data: { ...n.data, sections: [...n.data.sections!, { id, type: 'text' as const, title: id }] } } : n)) }, p); };
    add(a, 'fromA'); add(b, 'fromB');
    sync(a, b);
    const ids = readBoard(a).nodes.find((x) => x.id === 'c')!.data.sections!.map((s) => s.id);
    expect(ids.slice(0, 2)).toEqual(['s1', 's2']);
    expect(new Set(ids)).toEqual(new Set(['s1', 's2', 'fromA', 'fromB']));
    expect(readBoard(a)).toEqual(readBoard(b));
  });

  it('a card deleted by one person and edited by another stays deleted', () => {
    const a = boardDoc(board), b = fork(a);
    const pa = readBoard(a), pb = readBoard(b);
    writeBoard(a, { ...pa, nodes: pa.nodes.filter((n) => n.id !== 'b') }, pa);
    writeBoard(b, { ...pb, nodes: pb.nodes.map((n) => (n.id === 'b' ? { ...n, position: { x: 1, y: 1 } } : n)) }, pb);
    sync(a, b);
    expect(readBoard(a).nodes.map((n) => n.id).sort()).toEqual(['a', 'c']);
    expect(readBoard(a)).toEqual(readBoard(b));
  });

  it('reads damaged documents without throwing', () => {
    const doc = new Y.Doc();
    doc.getMap('nodes').set('x', 'not a map');
    const m = new Y.Map(); doc.getMap('nodes').set('y', m); m.set('x', 'nope'); m.set('data', 5);
    const e = new Y.Map(); doc.getMap('edges').set('e', e);
    const b = readBoard(doc);
    expect(b.nodes).toEqual([{ id: 'y', type: 'card', position: { x: 0, y: 0 }, data: { kind: 'note', title: '' } }]);
    expect(b.edges).toEqual([{ id: 'e', source: '', target: '' }]);
  });
});

describe('sync exchange', () => {
  const legacy = (): Board => ({ name: 'Old', nodes: [card('a')], edges: [] });

  it('converts an old board on first contact and replies with all of it', () => {
    const { doc, changed, reply } = syncExchange(null, legacy, { sv: new Uint8Array([0]), update: new Uint8Array() });
    expect(changed).toBe(true);
    const client = new Y.Doc();
    Y.applyUpdate(client, decodeSync(reply).update);
    expect(readBoard(client)).toEqual(readBoard(doc));
    expect(readBoard(client).name).toBe('Old');
  });

  it('applies the client update and replies with only what the client lacks', () => {
    const server = boardDoc(legacy());
    const stored = Y.encodeStateAsUpdate(server);
    const client = boardDoc(undefined, stored);
    const p = readBoard(client);
    writeBoard(client, { ...p, nodes: [...p.nodes, card('new')] }, p);
    const req = decodeSync(encodeSync(Y.encodeStateVector(client), Y.encodeStateAsUpdate(client, Y.encodeStateVector(server))));
    const res = syncExchange(stored, legacy, req);
    expect(res.changed).toBe(true);
    expect(readBoard(res.doc).nodes.map((n) => n.id)).toEqual(['a', 'new']);
    expect(decodeSync(res.reply).update.length).toBeLessThan(10);
  });

  it('reports no change for an empty or repeated update', () => {
    const stored = Y.encodeStateAsUpdate(boardDoc(legacy()));
    expect(syncExchange(stored, legacy, { sv: new Uint8Array([0]), update: new Uint8Array() }).changed).toBe(false);
    expect(syncExchange(stored, legacy, { sv: new Uint8Array([0]), update: stored }).changed).toBe(false);
  });

  it('lets the check correct what a client wrote, and sends the correction back', () => {
    const stored = Y.encodeStateAsUpdate(boardDoc(legacy()));
    const client = boardDoc(undefined, stored);
    const p = readBoard(client);
    writeBoard(client, { ...p, nodes: [card('a', 0, 0, { src: 'https://evil.example/x.png' })] }, p);
    const res = syncExchange(stored, legacy, { sv: Y.encodeStateVector(client), update: Y.encodeStateAsUpdate(client) }, (doc, touched) => {
      expect([...touched.nodes]).toEqual(['a']);
      const b = readBoard(doc);
      writeBoard(doc, { ...b, nodes: b.nodes.map((n) => ({ ...n, data: { ...n.data, src: '' } })) }, b);
    });
    Y.applyUpdate(client, decodeSync(res.reply).update);
    expect(readBoard(client).nodes[0].data.src).toBe('');
  });
});

describe('convergence under random concurrent edits', () => {
  // A small deterministic random generator, so a failure can be replayed from its seed.
  const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) it(`seed ${seed}`, () => {
    const r = rng(seed);
    const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
    const base = boardDoc({ nodes: Array.from({ length: 8 }, (_, i) => card(`n${i}`, i * 10, 0, { sections: [{ id: `s${i}`, type: 'text', title: 'T' }] })), edges: [edge('e0', 'n0', 'n1')] });
    const docs = [base, fork(base), fork(base)];
    for (let round = 0; round < 30; round++) {
      for (const doc of docs) {
        const prev = readBoard(doc);
        let nodes = prev.nodes, edges = prev.edges;
        for (let k = 0; k < 3; k++) {
          const op = r();
          const target = nodes.length ? pick(nodes) : undefined;
          if (op < 0.15) nodes = [...nodes, card(`n${round}-${k}-${Math.floor(r() * 1e6)}`, r() * 100, r() * 100)];
          else if (op < 0.25 && target) nodes = nodes.filter((n) => n !== target);
          else if (op < 0.45 && target) nodes = nodes.map((n) => (n === target ? { ...n, position: { x: r() * 1000, y: r() * 1000 } } : n));
          else if (op < 0.6 && target) nodes = nodes.map((n) => (n === target ? { ...n, data: { ...n.data, title: `t${r()}`, color: pick(['red', 'blue', undefined]) } } : n));
          else if (op < 0.75 && target) nodes = nodes.map((n) => (n === target ? { ...n, data: { ...n.data, sections: [...(n.data.sections ?? []).filter(() => r() > 0.3), { id: `x${Math.floor(r() * 1e6)}`, type: 'text', title: 'new', text: String(r()) }] } } : n));
          else if (op < 0.85 && nodes.length > 1) edges = [...edges, edge(`e${Math.floor(r() * 1e6)}`, pick(nodes).id, pick(nodes).id, { label: 'l' })];
          else if (op < 0.92 && edges.length) { const e = pick(edges); edges = edges.filter((x) => x !== e); }
          else if (target) nodes = nodes.map((n) => (n === target ? { ...n, width: r() > 0.5 ? 300 : undefined } : n));
        }
        writeBoard(doc, { nodes, edges }, prev);
      }
      // Sometimes only some of them meet, like people on a slow connection.
      if (r() < 0.5) sync(docs[0], docs[1]); else if (r() < 0.5) sync(docs[1], docs[2]); else sync(...docs);
    }
    sync(...docs);
    // Same content in the same order (which is the stacking order on the board).
    const [a, b, c] = docs.map((d) => readBoard(d));
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    // And the document itself reads back the same after a round trip through bytes.
    expect(readBoard(fork(docs[0]))).toEqual(a);
  });
});
