import type { Edge, Node } from '@xyflow/react';
import { AlignLeft, Building2, Calendar, FileText, Image, Link2, List, ListChecks, MapPin, MessageSquareText, Quote, StickyNote, Table, User } from 'lucide-react';

export const KINDS = {
  note: { label: 'Note', icon: StickyNote },
  person: { label: 'Person', icon: User },
  org: { label: 'Organization', icon: Building2 },
  place: { label: 'Place', icon: MapPin },
  event: { label: 'Event', icon: Calendar },
  claim: { label: 'Claim', icon: MessageSquareText },
  source: { label: 'Link', icon: Link2 },
  document: { label: 'Source', icon: FileText },
  image: { label: 'Image', icon: Image },
} as const;
export type Kind = keyof typeof KINDS;

export const STATUSES = {
  verified: 'Verified',
  alleged: 'Alleged',
  hypothesis: 'Hypothesis',
  question: 'Open question',
} as const;
export type Status = keyof typeof STATUSES;

export const SHAPES = { card: 'Card', circle: 'Circle', square: 'Square', pill: 'Pill' } as const;
/** What each shape is for, so boards read the same way everywhere. */
export const SHAPE_USE: Record<keyof typeof SHAPES, string> = {
  card: 'Most notes: claims, events, sources, anything with detail',
  circle: 'People',
  square: 'Organisations and groups',
  pill: 'Places and short labels',
};
export type Shape = keyof typeof SHAPES;

export const COLORS = { none: 'None', blue: 'Blue', green: 'Green', amber: 'Amber', red: 'Red', purple: 'Purple' } as const;
/** Line colours for connections: the same names as card colours, strong enough to read as a thin line. */
export const EDGE_COLORS: Record<keyof typeof COLORS, string> = { none: '#A9A59B', blue: '#2E5BD8', green: '#2F8A55', amber: '#B7791F', red: '#CC4436', purple: '#7652D6' };
export type EdgeColor = keyof typeof COLORS;
/** Which ends of a connection carry an arrow head. New connections point one way. */
export const ARROWS = { none: 'None', end: 'One way', both: 'Both ways' } as const;
export type Arrows = keyof typeof ARROWS;
export const LINES = { solid: 'Solid', dashed: 'Dashed' } as const;
export type Line = keyof typeof LINES;
/** What a connection stores beyond its label. Defaults (grey, one way, solid) are left out. */
export type EdgeData = { color?: EdgeColor; arrows?: Exclude<Arrows, 'end'>; line?: Exclude<Line, 'solid'> };

export const SECTION_TYPES = {
  checklist: { label: 'Checklist', icon: ListChecks },
  points: { label: 'Points', icon: List },
  text: { label: 'Text', icon: AlignLeft },
  quote: { label: 'Quote', icon: Quote },
  link: { label: 'Link', icon: Link2 },
  table: { label: 'CSV table', icon: Table },
} as const;
/** New sections show on the card face by default until this many are shown; the user can show or hide any of them. */
export const DEFAULT_SHOWN = 3;
export type ChecklistItem = { id: string; text: string; done: boolean };
export const MARKERS = { dot: 'Dots', number: 'Numbers', tick: 'Ticks', cross: 'Crosses', none: 'No marker' } as const;
export type Marker = keyof typeof MARKERS;
export type Section = { id: string; type: keyof typeof SECTION_TYPES; title: string; text?: string; url?: string; items?: ChecklistItem[]; marker?: Marker; pinned?: boolean;
  rows?: string[][]; file?: string; // table: header row first, and the CSV file it came from
};

/** x and y are the point of the image kept in view, in % from its left and top; zoom is 1 (fill the shape) or more. */
export type ImageFrame = { x: number; y: number; zoom: number };
/** Styles that place an image in its box by its frame. It works for any box shape: the box only needs to clip. */
export const frameStyle = (f?: ImageFrame) => f && {
  objectPosition: `${f.x}% ${f.y}%`,
  ...(f.zoom > 1 && { transform: `scale(${f.zoom})`, transformOrigin: `${f.x}% ${f.y}%` }),
};

/** A picture on a card. The first of a card's pictures is the one shown on the board. */
export type CardImage = { src: string; frame?: ImageFrame };
/** All of a card's pictures, the shown one first. */
export const cardImages = (d: Pick<CardData, 'src' | 'frame' | 'images'>): CardImage[] =>
  [...(d.src ? [{ src: d.src, ...(d.frame && { frame: d.frame }) }] : []), ...(d.images ?? []).filter((i) => i?.src)];
/** Every image address a card uses, for saving, sharing, copying and cleaning up. */
export const imageSrcs = (d: Pick<CardData, 'src' | 'images'>) => [d.src, ...(d.images ?? []).map((i) => i?.src)].filter((s): s is string => !!s);
/** The same card with each image address rewritten (e.g. re-uploaded, or served through a share link). */
export function mapImageSrcs<D extends Pick<CardData, 'src' | 'images'>>(d: D, f: (src: string) => string): D {
  return { ...d, ...(d.src && { src: f(d.src) }), ...(d.images && { images: d.images.map((i) => ({ ...i, src: f(i.src) })) }) };
}
/** Async version of mapImageSrcs, for uploads. Runs one at a time. */
export async function mapImageSrcsAsync<D extends Pick<CardData, 'src' | 'images'>>(d: D, f: (src: string) => Promise<string>): Promise<D> {
  const src = d.src ? await f(d.src) : d.src;
  const images: CardImage[] | undefined = d.images ? [] : undefined;
  for (const i of d.images ?? []) images!.push({ ...i, src: await f(i.src) });
  return { ...d, ...(d.src && { src }), ...(images && { images }) };
}
/** Card fields for a list of pictures, the first one shown. */
export const fromImages = (list: CardImage[]): Pick<CardData, 'src' | 'frame' | 'images'> => ({
  src: list[0]?.src ?? '', frame: list[0]?.frame, images: list.length > 1 ? list.slice(1) : undefined,
});

export type CardData = {
  kind: Kind;
  title: string;
  summary?: string;
  sections?: Section[];
  start?: boolean; // the card the board opens on
  tags?: string[];
  status?: Status;
  shape?: Shape;
  order?: string[]; // section order in the panel: 'f:status', 'f:date', 'f:location', 'f:image', 'f:source' and 's:<section id>'
  color?: keyof typeof COLORS;
  date?: string;
  src?: string; // image
  frame?: ImageFrame; // how the image sits in the card or disc: which point to keep in view, and how far to zoom
  images?: CardImage[]; // more pictures, seen in the card's panel; src is the one shown on the card
  hideImage?: boolean; // keep the pictures in the panel only, not on the board
  location?: string; map?: string; // where it is: a place name and a map link (Google Maps or any https link)
  author?: string; publisher?: string; url?: string; published?: string; accessed?: string; reference?: string; excerpt?: string; // source/document
};
export type CardNode = Node<CardData, 'card'>;
export type Project = {
  id: string; name: string; nodes: CardNode[]; edges: Edge[]; updatedAt?: number; example?: boolean; shared?: string;
  role?: 'owner' | 'editor' | 'viewer'; owner?: string; // boards others invited you to
};
export type Desk = { name: string; symbol: string; logo?: string; seeded?: string[] };
