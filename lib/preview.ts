import type { Edge } from '@xyflow/react';
import type { CardNode, Project } from './types';

/** A few hundred bytes describing a board's layout, enough to draw its thumbnail without loading it. */
// v2 adds a short title, the card colour and the claim status for the first cards, so thumbnails read as boards.
export type Preview = { v?: 2; n: [x: number, y: number, w: number, h: number, circle: 0 | 1, title?: string, color?: string, status?: string][]; e: [from: number, to: number][] };
export type ProjectSummary = { id: string; name: string; updatedAt: number; example?: boolean; shared?: string; cards: number; preview: Preview | null };

const MAX_NODES = 200, MAX_EDGES = 300, MAX_TITLED = 60, TITLE_LEN = 28;

export function previewOf(nodes: CardNode[], edges: Edge[]): Preview {
  const shown = nodes.slice(0, MAX_NODES);
  const index = new Map(shown.map((n, i) => [n.id, i]));
  return {
    v: 2,
    n: shown.map((n, i) => {
      const circle = n.data.shape === 'circle' || n.data.shape === 'square';
      const box: Preview['n'][number] = [Math.round(n.position.x), Math.round(n.position.y), circle ? 64 : Math.round(n.width ?? 224), circle ? 64 : Math.round(n.height ?? (n.data.kind === 'image' ? 160 : 92)), circle ? 1 : 0];
      if (i < MAX_TITLED) box.push((n.data.title ?? '').slice(0, TITLE_LEN), n.data.color && n.data.color !== 'none' ? n.data.color : '', n.data.status ?? '');
      return box;
    }),
    e: edges.flatMap((e) => (index.has(e.source) && index.has(e.target) ? [[index.get(e.source)!, index.get(e.target)!] as [number, number]] : [])).slice(0, MAX_EDGES),
  };
}

export const summaryOf = (p: Project): ProjectSummary =>
  ({ id: p.id, name: p.name, updatedAt: p.updatedAt ?? Date.now(), example: p.example, shared: p.shared, cards: p.nodes.length, preview: previewOf(p.nodes, p.edges) });
