import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { boardDoc, decodeSync, encodeSync, readBoard, syncExchange, writeBoard, type Board } from '@/lib/board-doc';
import { BoardSession } from '@/lib/board-session';
import type { CardNode } from '@/lib/types';

/**
 * A 10,000-card board: the costs that run on every drag frame and every save must stay small, and must not
 * grow with the board where they don't have to.
 */
const N = 10_000;
const big = (): Board => ({
  name: 'Big',
  nodes: Array.from({ length: N }, (_, i): CardNode => ({
    id: `n${i}`, type: 'card', position: { x: (i % 100) * 260, y: Math.floor(i / 100) * 140 },
    data: { kind: 'note', title: `Card ${i}`, summary: 'A short summary of what this card is about.', tags: ['a', 'b'],
      sections: [{ id: `s${i}`, type: 'text', title: 'Notes', text: 'Some notes '.repeat(10) }] },
  })),
  edges: Array.from({ length: N - 1 }, (_, i) => ({ id: `e${i}`, source: `n${i}`, target: `n${i + 1}`, label: 'then' })),
});
const time = (f: () => void, runs = 1) => { const t = performance.now(); for (let i = 0; i < runs; i++) f(); return (performance.now() - t) / runs; };
const report: Record<string, string> = {};

describe(`a board with ${N.toLocaleString()} cards`, () => {
  const board = big();
  const doc = boardDoc(board);
  const bytes = Y.encodeStateAsUpdate(doc);

  it('stores compactly', () => {
    const json = JSON.stringify(board).length;
    report['document size'] = `${(bytes.length / 1e6).toFixed(2)} MB (JSON ${(json / 1e6).toFixed(2)} MB)`;
    expect(bytes.length).toBeLessThan(json * 1.5);
  });

  it('a drag frame writes one tiny change, fast', () => {
    let prev = readBoard(doc);
    const updates: Uint8Array[] = [];
    doc.on('update', (u: Uint8Array) => updates.push(u));
    const per = time(() => {
      const nodes = prev.nodes.slice();
      nodes[5000] = { ...nodes[5000], position: { x: nodes[5000].position.x + 1, y: 0 } };
      const next = { ...prev, nodes };
      writeBoard(doc, next, prev);
      prev = next;
    }, 60);
    report['drag frame (write to document)'] = `${per.toFixed(2)} ms`;
    report['drag frame (bytes sent)'] = `${updates.at(-1)!.length} bytes`;
    expect(per).toBeLessThan(8); // half a frame at 60 fps
    expect(updates.at(-1)!.length).toBeLessThan(40);
  });

  it('a save sends only what changed, and the server applies it quickly', () => {
    const server = Y.encodeStateAsUpdate(doc);
    const client = boardDoc(undefined, server);
    const prev = readBoard(client);
    writeBoard(client, { ...prev, nodes: prev.nodes.map((n, i) => (i === 42 ? { ...n, data: { ...n.data, title: 'Edited' } } : n)) }, prev);
    const body = encodeSync(Y.encodeStateVector(client), Y.encodeStateAsUpdate(client, Y.encodeStateVector(boardDoc(undefined, server))));
    report['save request'] = `${body.length} bytes`;
    expect(body.length).toBeLessThan(2000);
    let res!: ReturnType<typeof syncExchange>;
    const ms = time(() => { res = syncExchange(server, () => ({ nodes: [], edges: [] }), decodeSync(body)); });
    const snap = time(() => { readBoard(res.doc); Y.encodeStateAsUpdate(res.doc); });
    report['server: apply a save'] = `${ms.toFixed(0)} ms (+ ${snap.toFixed(0)} ms to write the snapshot)`;
    expect(ms + snap).toBeLessThan(1500);
  });

  it('opens in reasonable time', () => {
    const ms = time(() => readBoard(boardDoc(undefined, bytes)));
    report['open (decode and read)'] = `${ms.toFixed(0)} ms`;
    expect(ms).toBeLessThan(2500);
  });

  it('a change from someone else updates only that card in the editor', async () => {
    const s = new BoardSession({ sync: async (b) => syncExchange(bytes, () => ({ nodes: [], edges: [] }), decodeSync(b)).reply });
    await s.open();
    let state = { nodes: [] as CardNode[], edges: [] as Board['edges'] };
    const store = { getState: () => state, setState: (x: typeof state) => { state = x; }, subscribe: () => () => {} };
    s.bind(store);
    const before = state.nodes;
    const other = boardDoc(undefined, bytes);
    const p = readBoard(other);
    writeBoard(other, { ...p, nodes: p.nodes.map((n, i) => (i === 7 ? { ...n, position: { x: 1, y: 1 } } : n)) }, p);
    const ms = time(() => Y.applyUpdate(s.doc, Y.encodeStateAsUpdate(other, Y.encodeStateVector(s.doc)), 'live'));
    report['remote change applied to editor'] = `${ms.toFixed(1)} ms`;
    expect(state.nodes[7].position).toEqual({ x: 1, y: 1 });
    expect(state.nodes.filter((n, i) => n !== before[i])).toHaveLength(1); // the other 9,999 keep their identity: React skips them
    expect(ms).toBeLessThan(50);
  });

  it('a drag frame through the editor’s store costs little', async () => {
    const { useBoard } = await import('@/lib/store');
    const s = new BoardSession({ sync: async (b) => syncExchange(bytes, () => ({ nodes: [], edges: [] }), decodeSync(b)).reply });
    await s.open();
    s.bind(useBoard);
    const per = time(() => {
      const nodes = useBoard.getState().nodes.slice();
      nodes[123] = { ...nodes[123], position: { x: nodes[123].position.x + 1, y: 5 }, dragging: true };
      useBoard.setState({ nodes });
    }, 60);
    report['drag frame (store → document)'] = `${per.toFixed(2)} ms`;
    expect(per).toBeLessThan(4);
    expect(readBoard(s.doc).nodes[123].position.y).toBe(5);
    void s.close();
  });

  it('report', () => { console.log('\n' + Object.entries(report).map(([k, v]) => `  ${k.padEnd(34)} ${v}`).join('\n')); });
});
