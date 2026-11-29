import type { CardNode } from './types';

export type Filter = { kinds: string[]; tags: string[]; statuses: string[]; hide: boolean };
export const NO_FILTER: Filter = { kinds: [], tags: [], statuses: [], hide: false };
export const filterCount = (f: Filter) => f.kinds.length + f.tags.length + f.statuses.length;

/** AND across groups, OR within a group; the search text matches any field. */
export function matches(n: CardNode, f: Filter, query: string) {
  const q = query.trim().toLowerCase();
  return (!f.kinds.length || f.kinds.includes(n.data.kind))
    && (!f.statuses.length || f.statuses.includes(n.data.status ?? ''))
    && (!f.tags.length || f.tags.some((t) => n.data.tags?.includes(t)))
    && (!q || JSON.stringify(n.data).toLowerCase().includes(q));
}
