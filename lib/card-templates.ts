import { Calendar, CircleCheck, FileText, Image, MapPin } from 'lucide-react';
import { DEFAULT_SHOWN, type CardData, type CardNode, type Kind } from './types';

/**
 * Every card is a note. A template only picks its icon and adds the sections that kind of note usually needs;
 * people can add or remove any of them afterwards.
 */
export const NOTE_TEMPLATES: { id: string; label: string; kind: Kind; preset: Partial<CardData> }[] = [
  { id: 'blank', label: 'Blank', kind: 'note', preset: {} },
  { id: 'person', label: 'Person', kind: 'person', preset: { shape: 'circle' } },
  { id: 'org', label: 'Organization', kind: 'org', preset: { shape: 'square' } },
  { id: 'place', label: 'Place', kind: 'place', preset: { shape: 'pill', location: '', map: '' } },
  { id: 'event', label: 'Event', kind: 'event', preset: { date: '' } },
  { id: 'claim', label: 'Claim', kind: 'claim', preset: { status: 'question' } },
  { id: 'source', label: 'Source', kind: 'document', preset: { author: '', publisher: '', url: '', published: '', reference: '' } },
  { id: 'image', label: 'Image', kind: 'image', preset: { src: '' } },
];

/** The icons a note can show. "Link" (the old source type) is kept for existing cards but no longer offered. */
export const NOTE_ICONS: Kind[] = ['note', 'person', 'org', 'place', 'event', 'claim', 'document', 'image'];

type FieldKey = keyof CardData;
/** Sections backed by fields on the card. A section is there when any of its fields is set, even to ''. */
export const FIELD_SECTIONS = {
  status: { label: 'Status', hint: 'Verified, alleged…', icon: CircleCheck, keys: ['status'] as FieldKey[], init: { status: 'question' } as Partial<CardData> },
  date: { label: 'Date', hint: '', icon: Calendar, keys: ['date'] as FieldKey[], init: { date: '' } as Partial<CardData> },
  location: { label: 'Location', hint: 'Place name and map link', icon: MapPin, keys: ['location', 'map'] as FieldKey[], init: { location: '', map: '' } as Partial<CardData> },
  image: { label: 'Image', hint: 'Upload or paste', icon: Image, keys: ['src', 'frame', 'images', 'hideImage'] as FieldKey[], init: { src: '' } as Partial<CardData> },
  source: { label: 'Source details', hint: 'Author, publisher, page', icon: FileText, keys: ['author', 'publisher', 'url', 'published', 'accessed', 'reference', 'excerpt'] as FieldKey[], init: { author: '', publisher: '', url: '', published: '', reference: '' } as Partial<CardData> },
};
export type FieldSection = keyof typeof FIELD_SECTIONS;
/** A card's map link, only when it is a web link that can be opened safely. */
export const mapUrl = (u?: string) => (u && /^https:\/\/\S+$/i.test(u.trim()) ? u.trim() : undefined);
export const hasField = (d: CardData, s: FieldSection) => FIELD_SECTIONS[s].keys.some((k) => d[k] !== undefined);
export const clearField = (s: FieldSection): Partial<CardData> => Object.fromEntries(FIELD_SECTIONS[s].keys.map((k) => [k, undefined]));
/** A note that hasn't been filled in yet shows the template picker. */
export const isBlank = (d: CardData) => d.kind === 'note' && !d.title && !d.summary && !d.sections?.length && !(Object.keys(FIELD_SECTIONS) as FieldSection[]).some((s) => hasField(d, s));

/**
 * Brings a card made before notes and templates into the current shape, so old and new cards behave the same:
 * - the old "Source" type becomes the Source icon; its details stay as the Source details section
 * - a profile or website link on a person, organisation or place becomes a Link section shown on the card
 * - image, event and claim cards get their Image, Date and Status sections, so the panel offers them
 * It never deletes content and running it twice changes nothing.
 */
export function migrateCard(d: CardData): CardData {
  const out: CardData = { ...d };
  if (out.kind === 'source') out.kind = 'document';
  const sourceKeys = ['author', 'publisher', 'published', 'accessed', 'reference', 'excerpt'] as const;
  if (out.url && ['person', 'org', 'place'].includes(out.kind) && !sourceKeys.some((k) => out[k])) {
    const sections = out.sections ?? [];
    const pinned = sections.filter((x) => x.pinned).length;
    out.sections = [...sections, { id: `link-${Math.random().toString(36).slice(2, 8)}`, type: 'link', title: 'Link', url: out.url, ...(pinned < DEFAULT_SHOWN && { pinned: true }) }];
    delete out.url;
  }
  if (out.kind === 'image' && out.src === undefined) out.src = '';
  if (out.kind === 'event' && out.date === undefined) out.date = '';
  if (out.kind === 'claim' && out.status === undefined) out.status = 'question';
  return out;
}

/** Migrates every card on a board. `changed` tells the caller to save the board back. */
export function migrateNodes(nodes: CardNode[]) {
  let changed = false;
  const next = nodes.map((n) => {
    const data = migrateCard(n.data);
    if (JSON.stringify(data) === JSON.stringify(n.data)) return n;
    changed = true;
    return { ...n, data };
  });
  return { nodes: next, changed };
}
