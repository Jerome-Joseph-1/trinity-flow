import { FIELD_SECTIONS, hasField, type FieldSection } from './card-templates';
import { SECTION_TYPES, type CardData, type CardNode } from './types';

export type Filter = { kinds: string[]; tags: string[]; statuses: string[]; has: string[]; hide: boolean };
export const NO_FILTER: Filter = { kinds: [], tags: [], statuses: [], has: [], hide: false };
export const filterCount = (f: Filter) => f.kinds.length + f.tags.length + f.statuses.length + f.has.length;

/** What a card can have: the built-in sections ('f:status', 'f:image'…) and the sections people add ('s:checklist'…). */
export const HAS_OPTIONS = [
  ...(Object.keys(FIELD_SECTIONS) as FieldSection[]).map((k) => ({ key: `f:${k}`, label: FIELD_SECTIONS[k].label, icon: FIELD_SECTIONS[k].icon })),
  ...(Object.keys(SECTION_TYPES) as (keyof typeof SECTION_TYPES)[]).map((k) => ({ key: `s:${k}`, label: SECTION_TYPES[k].label, icon: SECTION_TYPES[k].icon })),
];
export const cardHas = (d: CardData, key: string) => key.startsWith('f:')
  ? (key === 'f:image' ? !!d.src : hasField(d, key.slice(2) as FieldSection))
  : !!d.sections?.some((s) => s.type === key.slice(2));

/** AND across groups, OR within a group; the search text matches any field. */
export function matches(n: CardNode, f: Filter, query: string) {
  const q = query.trim().toLowerCase();
  return (!f.kinds.length || f.kinds.includes(n.data.kind))
    && (!f.statuses.length || f.statuses.includes(n.data.status ?? ''))
    && (!f.tags.length || f.tags.some((t) => n.data.tags?.includes(t)))
    && (!f.has.length || f.has.some((k) => cardHas(n.data, k)))
    && (!q || JSON.stringify(n.data).toLowerCase().includes(q));
}
