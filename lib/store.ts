import { create } from 'zustand';
import { addEdge, applyEdgeChanges, applyNodeChanges, type Connection, type Edge, type EdgeChange, type NodeChange } from '@xyflow/react';
import type { CardData, CardNode, EdgeData } from './types';

type Board = {
  nodes: CardNode[];
  edges: Edge[];
  onNodesChange: (c: NodeChange<CardNode>[]) => void;
  onEdgesChange: (c: EdgeChange[]) => void;
  onConnect: (c: Connection) => string;
  load: (nodes: CardNode[], edges: Edge[]) => void;
  addNode: (node: CardNode) => void;
  updateNode: (id: string, data: Partial<CardData>) => void;
  updateEdge: (id: string, patch: Partial<Edge>) => void;
  styleEdge: (id: string, patch: Partial<EdgeData>) => void;
  swapEdge: (id: string) => void;
  select: (ids: string[]) => void;
  setStart: (id: string | null) => void;
  resetSize: (ids: string[]) => void;
};

// The editor's view of the open board. lib/board-session.ts keeps it in step with the board's document,
// which also holds undo history, so this store only needs to describe what's on screen.
const content = (s: Board) => ({
  nodes: s.nodes.map(({ id, type, position, data, width, height }) => ({ id, type, position, data, width, height })),
  edges: s.edges.map(({ id, source, target, sourceHandle, targetHandle, label, data }) => ({ id, source, target, sourceHandle, targetHandle, label, ...(data && { data }) })),
});
const sel = <T extends { selected?: boolean }>(x: T, on: boolean) => (!!x.selected === on ? x : { ...x, selected: on });

export const useBoard = create<Board>()((set, get) => ({
  nodes: [],
  edges: [],
  onNodesChange: (c) => set({ nodes: applyNodeChanges(c, get().nodes) }),
  onEdgesChange: (c) => set({ edges: applyEdgeChanges(c, get().edges) }),
  onConnect: (c) => {
    const id = crypto.randomUUID();
    const edge: Edge = { ...c, id, label: '', selected: true };
    set({ edges: addEdge(edge, get().edges.map((e) => sel(e, false))), nodes: get().nodes.map((n) => sel(n, false)) });
    return id;
  },
  load: (nodes, edges) => set({ nodes, edges }),
  addNode: (node) => set({ nodes: [...get().nodes.map((n) => sel(n, false)), { ...node, selected: true }], edges: get().edges.map((e) => sel(e, false)) }),
  updateNode: (id, data) => set({ nodes: get().nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...data } } : n)) }),
  updateEdge: (id, patch) => set({ edges: get().edges.map((e) => (e.id === id ? { ...e, ...patch } : e)) }),
  // Default values are stored as absent, so older boards and new ones look the same in the data.
  styleEdge: (id, patch) => set({ edges: get().edges.map((e) => {
    if (e.id !== id) return e;
    const data: Record<string, unknown> = { ...e.data, ...patch };
    for (const k of Object.keys(data)) if (data[k] === undefined || data[k] === 'none' && k === 'color' || data[k] === 'end' || data[k] === 'solid') delete data[k];
    return { ...e, data };
  }) }),
  swapEdge: (id) => set({ edges: get().edges.map((e) => (e.id === id ? { ...e, source: e.target, target: e.source, sourceHandle: e.targetHandle, targetHandle: e.sourceHandle } : e)) }),
  resetSize: (ids) => set({ nodes: get().nodes.map((n) => (ids.includes(n.id) ? { ...n, width: undefined, height: undefined } : n)) }),
  setStart: (id) => set({ nodes: get().nodes.map((n) => (!!n.data.start === (n.id === id) ? n : { ...n, data: { ...n.data, start: n.id === id ? true : undefined } })) }),
  select: (ids) => { const on = new Set(ids); set({ nodes: get().nodes.map((n) => sel(n, on.has(n.id))), edges: get().edges.map((e) => sel(e, false)) }); },
}));

export const snapshot = () => content(useBoard.getState()) as { nodes: CardNode[]; edges: Edge[] };

/** Centre the board on the start card, a little zoomed in. Returns false when there is none. */
export function goToStart(rf: { setCenter: (x: number, y: number, o?: { zoom?: number; duration?: number }) => unknown }, duration = 400) {
  const n = useBoard.getState().nodes.find((x) => x.data.start);
  if (!n) return false;
  const round = n.data.shape === 'circle' || n.data.shape === 'square';
  // Boards read left to right, so the start card sits left of centre with what follows in view.
  const zoom = 1.15, shift = typeof window === 'undefined' ? 0 : (window.innerWidth * 0.18) / zoom;
  rf.setCenter(n.position.x + (n.measured?.width ?? (round ? 64 : 224)) / 2 + shift, n.position.y + (n.measured?.height ?? 92) / 2, { zoom, duration });
  return true;
}
