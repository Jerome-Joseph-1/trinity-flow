import { Calendar, CircleCheck, FileText, Image } from 'lucide-react';
import type { CardData, Kind } from './types';

/**
 * Every card is a note. A template only picks its icon and adds the sections that kind of note usually needs;
 * people can add or remove any of them afterwards.
 */
export const NOTE_TEMPLATES: { id: string; label: string; kind: Kind; preset: Partial<CardData> }[] = [
  { id: 'blank', label: 'Blank', kind: 'note', preset: {} },
  { id: 'person', label: 'Person', kind: 'person', preset: { shape: 'circle' } },
  { id: 'org', label: 'Organization', kind: 'org', preset: { shape: 'square' } },
  { id: 'place', label: 'Place', kind: 'place', preset: { shape: 'pill' } },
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
  image: { label: 'Image', hint: 'Upload or paste', icon: Image, keys: ['src'] as FieldKey[], init: { src: '' } as Partial<CardData> },
  source: { label: 'Source details', hint: 'Author, publisher, page', icon: FileText, keys: ['author', 'publisher', 'url', 'published', 'accessed', 'reference', 'excerpt'] as FieldKey[], init: { author: '', publisher: '', url: '', published: '', reference: '' } as Partial<CardData> },
};
export type FieldSection = keyof typeof FIELD_SECTIONS;
export const hasField = (d: CardData, s: FieldSection) => FIELD_SECTIONS[s].keys.some((k) => d[k] !== undefined);
export const clearField = (s: FieldSection): Partial<CardData> => Object.fromEntries(FIELD_SECTIONS[s].keys.map((k) => [k, undefined]));
/** A note that hasn't been filled in yet shows the template picker. */
export const isBlank = (d: CardData) => d.kind === 'note' && !d.title && !d.summary && !d.sections?.length && !(Object.keys(FIELD_SECTIONS) as FieldSection[]).some((s) => hasField(d, s));
