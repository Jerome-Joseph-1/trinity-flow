'use client';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { DropdownMenu } from 'radix-ui';
import {
  AlignLeft, ArrowDown, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUp, GripVertical, Calendar, ChevronDown, Eye, EyeOff, ExternalLink, Flag, Minimize2, Globe, Link2, MapPin, Maximize2, MoreHorizontal, Plus, Search, Tag, Trash2, User, X,
} from 'lucide-react';
import { useBoard } from '@/lib/store';
import {
  cardImages, fromImages, COLORS, KINDS, DEFAULT_SHOWN, SECTION_TYPES, SHAPES, SHAPE_USE, STATUSES,
  MARKERS, type CardData, type CardNode, type Kind, type Marker, type Section, type Shape, type Status,
EDGE_COLORS, ARROWS, LINES, type EdgeColor, type EdgeData, type Arrows, type Line,
} from '@/lib/types';
import { STATUS_ICON } from './board';
import { Tip } from './ui';
import { MarkerGlyph } from './marker';
import { ImageDrop } from './image-drop';
import { clearField, FIELD_SECTIONS, hasField, isBlank, mapUrl, NOTE_ICONS, NOTE_TEMPLATES, type FieldSection } from '@/lib/card-templates';
import { notePlain, wordCount } from '@/lib/note-text';

// The editor is loaded only when a card with a note is open.
const NotePreviewBody = dynamic(() => import('./note-editor').then((m) => m.NotePreviewBody), { ssr: false });
const NoteDialog = dynamic(() => import('./note-editor').then((m) => m.NoteDialog), { ssr: false });
// The table grid is loaded only when a card with a table is open.
const TableSection = dynamic(() => import('./table-section').then((m) => m.TableSection), { ssr: false });

function Note({ s, set, cardTitle, readOnly }: { s: Section; set: (p: Partial<Section>) => void; cardTitle: string; readOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const text = s.text ?? '';
  const words = wordCount(text);
  const show = (e: React.MouseEvent) => { e.preventDefault(); setOpen(true); };
  return (
    <>
      <div className={`docp${text.trim() ? '' : ' empty'}`}>
        {text.trim() ? <div className="docp-body"><NotePreviewBody text={text} /></div> : <span className="muted">{readOnly ? 'Empty' : 'Write a note…'}</span>}
        <div className="docp-f">{words > 0 && <span>{words} word{words === 1 ? '' : 's'}</span>}<Maximize2 size={14} className="push" /></div>
        {/* A link, not a button, so it still opens on read-only boards (where the form is disabled). */}
        <a href="#note" className="docp-open" aria-label={`Open ${s.title}`} title={notePlain(text).slice(0, 80) || undefined} onClick={show} />
      </div>
      {open && <NoteDialog text={text} readOnly={readOnly} cardTitle={cardTitle} sectionTitle={s.title} onChange={(t) => set({ text: t })} onClose={() => setOpen(false)} />}
    </>
  );
}

/** A place name, and a map link so readers can open it. With no link yet, a search for the name helps find one. */
function LocationFields({ d, readOnly, update }: { d: CardData; readOnly?: boolean; update: (p: Partial<CardData>) => void }) {
  const link = mapUrl(d.map);
  const query = (d.location || d.title || '').trim();
  return (
    <div className="fields">
      <label><span>Name</span><input className="input" value={d.location ?? ''} placeholder="e.g. Kholat Syakhl, northern Urals" readOnly={readOnly} onChange={(e) => update({ location: e.target.value })} /></label>
      <label><span>Map link</span><input className="input" type="url" value={d.map ?? ''} placeholder="Paste a Google Maps link" readOnly={readOnly} onChange={(e) => update({ map: e.target.value })} /></label>
      {link ? <a className="loc-act" href={link} target="_blank" rel="noopener noreferrer"><MapPin size={14} />Open in maps<ExternalLink size={12} /></a>
        : query && !readOnly && <a className="loc-act" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`} target="_blank" rel="noopener noreferrer"><Search size={14} />Find “{query}” on Google Maps<ExternalLink size={12} /></a>}
      {d.map && !link && <span className="loc-err">Use a link that starts with https://</span>}
    </div>
  );
}

/** The width-to-height ratio of a card's picture as the board shows it, so the frame preview matches. */
const imageAspect = (id: string) => {
  if (typeof document === 'undefined') return undefined;
  const r = document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"] .card-img`)?.getBoundingClientRect();
  return r && r.height ? r.width / r.height : undefined;
};

const LABELS = ['supports', 'contradicts', 'employed by', 'appears in', 'occurred before', 'reported by', 'owns', 'about'];
// Source details: who published it, where, and which page or minute.
const SOURCE_FIELDS: [keyof CardData, string, string?][] = [
  ['author', 'Author'], ['publisher', 'Publisher'], ['url', 'Link', 'url'], ['published', 'Published', 'date'], ['reference', 'Page or time'], ['excerpt', 'Excerpt'],
];
/** Small line drawings for the arrow and line pickers. */
function LineGlyph({ arrows = 'none', dashed }: { arrows?: Arrows; dashed?: boolean }) {
  const head = (x: number, dir: 1 | -1) => `M${x - 5 * dir} 1.5 ${x} 6l${-5 * dir} 4.5`;
  return (
    <svg width="40" height="12" viewBox="0 0 40 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 6h32" strokeDasharray={dashed ? '4 4' : undefined} />
      {arrows !== 'none' && <path d={head(36, 1)} />}
      {arrows === 'both' && <path d={head(4, -1)} />}
    </svg>
  );
}

const SHAPE_ICON: Record<Shape, string> = { card: 'shape-card', circle: 'shape-circle', square: 'shape-square', pill: 'shape-pill' };
const uid = () => crypto.randomUUID().slice(0, 8);
// Items added in this session take the cursor; existing empty items don't when the panel opens.
const fresh = new Set<string>();
const newItem = () => { const id = uid(); fresh.add(id); return { id, text: '', done: false }; };
const freshTitles = new Set<string>();
/** Call when a card is created: its title takes the cursor the first time the panel shows it. */
export const focusTitleNext = (id: string) => { freshTitles.add(id); };
/** Focuses an element when it mounts, once, if `id` is waiting in `pending`. */
const focusOnce = (pending: Set<string>, id: string) => (el: HTMLElement | null) => { if (el && pending.delete(id)) el.focus(); };

function Row({ icon: Icon, label, children }: { icon: React.ComponentType<{ size?: number }>; label: string; children: React.ReactNode }) {
  return <div className="prow"><span className="k"><Icon size={16} />{label}</span><div className="v">{children}</div></div>;
}

export function Inspector({ readOnly, onClose, onFocus, onDeleted, uploadImage, onViewImage }: {
  readOnly?: boolean; onClose: () => void; onFocus: (id: string) => void; onDeleted?: () => void; onViewImage?: (id: string, index: number) => void;
  uploadImage: (id: string, file: File, onProgress: (fraction: number) => void) => Promise<string>;
}) {
  const { nodes, edges, updateNode, updateEdge, styleEdge, swapEdge, onEdgesChange, onNodesChange } = useBoard();
  const [dragKey, setDragKey] = useState<string | null>(null); // the section being dragged in the card panel
  const node = nodes.find((n) => n.selected);
  const edge = !node ? edges.find((e) => e.selected) : undefined;
  if (!node && !edge) return null;
  const title = (id: string) => nodes.find((n) => n.id === id)?.data.title || 'Untitled';
  const close = <Tip label="Close  Esc"><button className="ib" onClick={onClose} aria-label="Close"><X size={16} /></button></Tip>;

  if (edge) return (
    <aside className="inspector" aria-label="Connection">
      <div className="insp-h"><span className="kind-btn static">Connection</span><span className="grow" />
        {!readOnly && <Tip label="Delete  ⌫"><button className="ib" onClick={() => { onEdgesChange([{ type: 'remove', id: edge.id }]); onDeleted?.(); }} aria-label="Delete connection"><Trash2 size={16} /></button></Tip>}{close}</div>
      <fieldset className="insp-b" disabled={readOnly}>
        <div className="crow static ends"><span className="ell">{title(edge.source)}</span><ArrowRight size={16} /><span className="ell">{title(edge.target)}</span>
          {!readOnly && <Tip label="Swap direction"><button className="ib sm" onClick={() => swapEdge(edge.id)} aria-label="Swap direction"><ArrowLeftRight size={16} /></button></Tip>}</div>
        <div className="sec2">
          <label className="sec2-h" htmlFor="edge-label">Label</label>
          <input id="edge-label" className="input" value={String(edge.label ?? '')} placeholder="e.g. supports"
            onChange={(e) => updateEdge(edge.id, { label: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && onClose()} />
          <div className="suggest">{LABELS.map((l) => <button key={l} className="chip btn-chip" onClick={() => updateEdge(edge.id, { label: l })}>{l}</button>)}</div>
        </div>
        <div className="sec2">
          <span className="sec2-h">Colour</span>
          <div className="dots" role="radiogroup" aria-label="Line colour">
            {(Object.keys(COLORS) as EdgeColor[]).map((c) => {
              const on = ((edge.data?.color as EdgeColor) ?? 'none') === c;
              return <button key={c} role="radio" aria-checked={on} aria-label={COLORS[c]} title={COLORS[c]} className={`dot line${on ? ' on' : ''}`} style={{ background: EDGE_COLORS[c] }} onClick={() => styleEdge(edge.id, { color: c })} />;
            })}
          </div>
        </div>
        <div className="sec2">
          <span className="sec2-h" id="edge-arrows">Arrows</span>
          <div className="opts three" role="radiogroup" aria-labelledby="edge-arrows">
            {(Object.keys(ARROWS) as Arrows[]).map((a) => {
              const on = ((edge.data as EdgeData | undefined)?.arrows ?? 'end') === a;
              return <button key={a} role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => styleEdge(edge.id, { arrows: a as EdgeData['arrows'] })}><LineGlyph arrows={a} />{ARROWS[a]}</button>;
            })}
          </div>
        </div>
        <div className="sec2">
          <span className="sec2-h" id="edge-line">Line</span>
          <div className="opts" role="radiogroup" aria-labelledby="edge-line">
            {(Object.keys(LINES) as Line[]).map((l) => {
              const on = ((edge.data as EdgeData | undefined)?.line ?? 'solid') === l;
              return <button key={l} role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => styleEdge(edge.id, { line: l as EdgeData['line'] })}><LineGlyph dashed={l === 'dashed'} />{LINES[l]}</button>;
            })}
          </div>
          <p className="hint">Use dashed lines for links you haven’t confirmed yet.</p>
        </div>
      </fieldset>
    </aside>
  );

  const n = node!;
  const d = n.data;
  const update = (patch: Partial<CardData>) => updateNode(n.id, patch);
  const ord = sectionOrder(d, update, dragKey, setDragKey, readOnly);
  const KindIcon = KINDS[d.kind].icon;
  return (
    <aside className="inspector" aria-label="Card details">
      <div className="insp-h">
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild><button className="kind-btn" aria-label={`Icon: ${KINDS[d.kind].label}. Change icon`}><KindIcon size={16} />{KINDS[d.kind].label}<ChevronDown size={14} /></button></DropdownMenu.Trigger>
          <DropdownMenu.Portal><DropdownMenu.Content className="menu" align="start" sideOffset={4}>
            <DropdownMenu.Label className="m-label">Icon</DropdownMenu.Label>
            {NOTE_ICONS.map((k) => {
              const Icon = KINDS[k].icon;
              return <DropdownMenu.Item key={k} className="mi" onSelect={() => update({ kind: k })}><Icon size={16} />{KINDS[k].label}{d.kind === k && <span className="end">✓</span>}</DropdownMenu.Item>;
            })}
          </DropdownMenu.Content></DropdownMenu.Portal>
        </DropdownMenu.Root>
        <span className="grow" />
        {!readOnly && <Tip label={d.start ? 'Start card (board opens here)' : 'Set as start card'}><button className={`ib${d.start ? ' eye on' : ''}`} aria-pressed={!!d.start} aria-label="Start here" onClick={() => useBoard.getState().setStart(d.start ? null : n.id)}><Flag size={16} /></button></Tip>}
        {!readOnly && <Tip label="Delete  ⌫"><button className="ib" onClick={() => { onNodesChange([{ type: 'remove', id: n.id }]); onDeleted?.(); }} aria-label="Delete card"><Trash2 size={16} /></button></Tip>}
        {close}
      </div>

      <fieldset className="insp-b" disabled={readOnly}>
        <textarea key={n.id} className="insp-t" rows={Math.max(1, Math.ceil((d.title.length + 1) / 30))} value={d.title} placeholder="Untitled" ref={readOnly ? undefined : focusOnce(freshTitles, n.id)} onChange={(e) => update({ title: e.target.value })} aria-label="Title" />
        {!readOnly && isBlank(d) && (
          <div className="tpick">
            <span className="tpick-l">Start from a template</span>
            <div className="tpick-g">
              {NOTE_TEMPLATES.map((t) => {
                const Icon = KINDS[t.kind].icon;
                return <button key={t.id} className={t.id === 'blank' ? 'on' : ''} onClick={() => update({ kind: t.kind, ...t.preset })}><Icon size={18} />{t.label}</button>;
              })}
            </div>
            <p className="hint">A template sets the icon and adds the sections that kind of note needs. You can add or remove sections any time.</p>
          </div>
        )}
        <div className="plist">
          <Row icon={AlignLeft} label="Summary">
            <input className="bare" value={d.summary ?? ''} placeholder="Add a one-line summary" onChange={(e) => update({ summary: e.target.value })} />
          </Row>
          <Row icon={Tag} label="Tags"><Tags tags={d.tags ?? []} onChange={(tags) => update({ tags })} /></Row>
          <Row icon={() => <span className="shape-k" />} label="Shape">
            <div className="shape-w"><div className="shape-t" role="radiogroup" aria-label="Shape">
              {(Object.keys(SHAPES) as Shape[]).map((s) => (
                <Tip key={s} label={`${SHAPES[s]}: ${SHAPE_USE[s].toLowerCase()}`}><button role="radio" aria-checked={(d.shape ?? 'card') === s} aria-label={`${SHAPES[s]}, for ${SHAPE_USE[s].toLowerCase()}`} className={(d.shape ?? 'card') === s ? 'on' : ''} onClick={() => update({ shape: s })}><span className={SHAPE_ICON[s]} /></button></Tip>
              ))}
              {n.height && <Tip label="Reset size"><button className="ib sm push" aria-label="Reset size" onClick={() => useBoard.getState().resetSize([n.id])}><Minimize2 size={15} /></button></Tip>}
            </div></div>
          </Row>
          <Row icon={() => <span className={`dot tint-${d.color ?? 'none'}`} />} label="Colour">
            <div className="dots" role="radiogroup" aria-label="Colour">
              {(Object.keys(COLORS) as (keyof typeof COLORS)[]).map((c) => (
                <button key={c} role="radio" aria-checked={(d.color ?? 'none') === c} aria-label={COLORS[c]} title={COLORS[c]} className={`dot tint-${c}${(d.color ?? 'none') === c ? ' on' : ''}`} onClick={() => update({ color: c })} />
              ))}
            </div>
          </Row>
        </div>

        <div className="sec2 sects">
          <div className="sec2-h" style={{ order: -2 }}>Sections</div>
          {(Object.keys(FIELD_SECTIONS) as FieldSection[]).filter((k) => hasField(d, k)).map((k) => {
            const f = FIELD_SECTIONS[k];
            return (
              <div key={k} className={`sect${ord.dragging === `f:${k}` ? ' dragging' : ''}`} {...ord.props(`f:${k}`)}>
                <div className="sect-h">{!readOnly && <Grip k={`f:${k}`} ord={ord} label={f.label} />}<f.icon size={16} /><span className="sect-t">{f.label}</span>
                  {k === 'image' && !readOnly && cardImages(d).length > 0 && (
                    <Tip label={d.hideImage ? 'Show on card' : 'Shown on card'}>
                      <button className={`ib sm eye push${d.hideImage ? '' : ' on'}`} aria-pressed={!d.hideImage} aria-label="Show on card" onClick={() => update({ hideImage: d.hideImage ? undefined : true })}>{d.hideImage ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                    </Tip>)}
                  {!readOnly && <MoveMenu k={`f:${k}`} ord={ord} remove={() => update(clearField(k))} removeLabel={`Remove ${f.label.toLowerCase()}`} />}</div>
                <div className="sect-b">
                  {k === 'status' && (
                    <div className="seg4" role="radiogroup" aria-label="Claim status">
                      {(Object.keys(STATUSES) as Status[]).map((st) => {
                        const Icon = STATUS_ICON[st];
                        return <button key={st} role="radio" aria-checked={d.status === st} className={d.status === st ? `on st-text-${st}` : ''} onClick={() => update({ status: st })}><Icon size={15} />{STATUSES[st]}</button>;
                      })}
                    </div>
                  )}
                  {k === 'date' && <input className="input" type="date" value={d.date ?? ''} aria-label="Date" onChange={(e) => update({ date: e.target.value })} />}
                  {k === 'location' && <LocationFields d={d} readOnly={readOnly} update={update} />}
                  {k === 'image' && <ImageDrop images={cardImages(d)} hidden={d.hideImage} alt={d.summary || d.title} readOnly={readOnly}
                    onView={onViewImage && ((i) => onViewImage(n.id, i))} upload={(file, pr) => uploadImage(n.id, file, pr)}
                    onChange={(list) => update(fromImages(list))}
                    shape={d.shape} aspect={imageAspect(n.id)} />}
                  {k === 'source' && (
                    <div className="fields">
                      {SOURCE_FIELDS.map(([key, label, type]) => (
                        <label key={key}><span>{label}</span><input className="input" type={type ?? 'text'} value={(d[key] as string) ?? ''} placeholder={type === 'url' ? 'https://' : ''} onChange={(e) => update({ [key]: e.target.value })} /></label>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <Sections sections={d.sections ?? []} onChange={(sections) => update({ sections })} cardTitle={d.title} readOnly={readOnly} ord={ord}
            extra={(Object.keys(FIELD_SECTIONS) as FieldSection[]).filter((k) => !hasField(d, k)).map((k) => ({ key: k, label: FIELD_SECTIONS[k].label, hint: FIELD_SECTIONS[k].hint, icon: FIELD_SECTIONS[k].icon, add: () => update(FIELD_SECTIONS[k].init) }))} />
        </div>

        <div className="sec2">
          <div className="sec2-h">Connections
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild><button className="btn sm push"><Plus size={14} />Connect</button></DropdownMenu.Trigger>
              <DropdownMenu.Portal><DropdownMenu.Content className="menu scroll" align="end" sideOffset={4}>
                <DropdownMenu.Label className="m-label">Connect to…</DropdownMenu.Label>
                {nodes.filter((o) => o.id !== n.id).map((o) => (
                  <DropdownMenu.Item key={o.id} className="mi" onSelect={() => useBoard.getState().onConnect({ source: n.id, target: o.id, sourceHandle: 'r', targetHandle: 'l' })}>
                    <span className="ell">{o.data.title || 'Untitled'}</span>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content></DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
          <Links node={n} edges={edges} title={title} onFocus={onFocus} />
        </div>
      </fieldset>
    </aside>
  );
}

function Links({ node, edges, title, onFocus }: { node: CardNode; edges: ReturnType<typeof useBoard.getState>['edges']; title: (id: string) => string; onFocus: (id: string) => void }) {
  const links = edges.filter((e) => e.source === node.id || e.target === node.id);
  if (!links.length) return <p className="muted">Drag from a dot on the card’s edge to another card, or use Connect.</p>;
  return <>{links.map((e) => {
    const out = e.source === node.id, other = out ? e.target : e.source;
    return <button key={e.id} className="crow" onClick={() => onFocus(other)}>
      {out ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}{e.label ? <span className="lab">{String(e.label)}</span> : null}<span className="ell">{title(other)}</span>
    </button>;
  })}</>;
}

function Tags({ tags, onChange }: { tags: string[]; onChange: (t: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => { const t = draft.trim(); if (t && !tags.includes(t)) onChange([...tags, t]); setDraft(''); };
  return (
    <div className="tags">
      {tags.map((t) => <span key={t} className="chip">{t}<button aria-label={`Remove ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}><X size={12} /></button></span>)}
      <input className="bare" value={draft} placeholder={tags.length ? '' : 'Add a tag'} onChange={(e) => setDraft(e.target.value)} onBlur={add}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } if (e.key === 'Backspace' && !draft && tags.length) onChange(tags.slice(0, -1)); }} />
    </div>
  );
}

/**
 * Section order for one card: built-in sections ('f:status'…) and the card's own sections ('s:<id>') in one list.
 * Each section gets a CSS order, so reordering never re-mounts editors. Drag the handle, or use Move up / Move down.
 */
type Order = ReturnType<typeof sectionOrder>;
function sectionOrder(d: CardData, update: (p: Partial<CardData>) => void, dragging: string | null, setDragging: (k: string | null) => void, readOnly?: boolean) {
  const keys = [...(Object.keys(FIELD_SECTIONS) as FieldSection[]).filter((k) => hasField(d, k)).map((k) => `f:${k}`), ...(d.sections ?? []).map((x) => `s:${x.id}`)];
  const saved = (d.order ?? []).filter((k) => keys.includes(k));
  const list = [...saved, ...keys.filter((k) => !saved.includes(k))];
  const put = (k: string, to: number) => { const next = list.filter((x) => x !== k); next.splice(Math.max(0, Math.min(to, next.length)), 0, k); update({ order: next }); };
  return {
    dragging,
    first: (k: string) => list.indexOf(k) === 0,
    last: (k: string) => list.indexOf(k) === list.length - 1,
    move: (k: string, delta: number) => put(k, list.indexOf(k) + delta),
    props: (k: string) => ({
      style: { order: list.indexOf(k) },
      onDragOver: (e: React.DragEvent) => { if (dragging && dragging !== k) e.preventDefault(); },
      onDrop: (e: React.DragEvent) => { e.preventDefault(); if (dragging && dragging !== k) put(dragging, list.indexOf(k)); setDragging(null); },
    }),
    start: (k: string) => !readOnly && setDragging(k),
    end: () => setDragging(null),
  };
}

function Grip({ k, ord, label }: { k: string; ord: Order; label: string }) {
  return (
    <Tip label="Drag to reorder">
      <span className="grip" draggable role="button" tabIndex={-1} aria-label={`Reorder ${label}`}
        onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', k); const box = (e.currentTarget as HTMLElement).closest('.sect'); if (box) e.dataTransfer.setDragImage(box, 20, 20); ord.start(k); }}
        onDragEnd={ord.end}><GripVertical size={15} /></span>
    </Tip>
  );
}

/** Move up, Move down and Remove for a built-in section. */
function MoveMenu({ k, ord, remove, removeLabel }: { k: string; ord: Order; remove: () => void; removeLabel: string }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild><button className="ib sm push" aria-label="Section options"><MoreHorizontal size={15} /></button></DropdownMenu.Trigger>
      <DropdownMenu.Portal><DropdownMenu.Content className="menu" align="end">
        <DropdownMenu.Item className="mi" disabled={ord.first(k)} onSelect={() => ord.move(k, -1)}><ArrowUp size={16} />Move up</DropdownMenu.Item>
        <DropdownMenu.Item className="mi" disabled={ord.last(k)} onSelect={() => ord.move(k, 1)}><ArrowDown size={16} />Move down</DropdownMenu.Item>
        <DropdownMenu.Separator className="m-sep" />
        <DropdownMenu.Item className="mi danger" onSelect={remove}><Trash2 size={16} />{removeLabel}</DropdownMenu.Item>
      </DropdownMenu.Content></DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

type Extra = { key: string; label: string; hint: string; icon: React.ComponentType<{ size?: number }>; add: () => void };
function Sections({ sections, onChange, cardTitle, readOnly, extra, ord }: { sections: Section[]; onChange: (s: Section[]) => void; cardTitle: string; readOnly?: boolean; extra: Extra[]; ord: Order }) {
  const pinned = sections.filter((s) => s.pinned).length;
  const set = (id: string, patch: Partial<Section>) => onChange(sections.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  return (
    <>
      {sections.length > 0 && <div className="sec2-sub muted" style={{ order: -1 }}>{pinned} shown on the card</div>}
      {sections.map((s) => {
        const Icon = SECTION_TYPES[s.type].icon;
        return (
          <div key={s.id} className={`sect${ord.dragging === `s:${s.id}` ? ' dragging' : ''}`} {...ord.props(`s:${s.id}`)}>
            <div className="sect-h">{!readOnly && <Grip k={`s:${s.id}`} ord={ord} label={s.title} />}<Icon size={16} />
              <input className="bare sect-t" value={s.title} onChange={(e) => set(s.id, { title: e.target.value })} aria-label="Section name" />
              <Tip label={s.pinned ? 'Shown on card' : 'Show on card'}>
                <button className={`ib sm eye${s.pinned ? ' on' : ''}`} aria-pressed={!!s.pinned} aria-label="Show on card" onClick={() => set(s.id, { pinned: !s.pinned })}>{s.pinned ? <Eye size={15} /> : <EyeOff size={15} />}</button>
              </Tip>
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild><button className="ib sm" aria-label="Section options"><MoreHorizontal size={15} /></button></DropdownMenu.Trigger>
                <DropdownMenu.Portal><DropdownMenu.Content className="menu" align="end">
                  <DropdownMenu.Item className="mi" disabled={ord.first(`s:${s.id}`)} onSelect={() => ord.move(`s:${s.id}`, -1)}><ArrowUp size={16} />Move up</DropdownMenu.Item>
                  <DropdownMenu.Item className="mi" disabled={ord.last(`s:${s.id}`)} onSelect={() => ord.move(`s:${s.id}`, 1)}><ArrowDown size={16} />Move down</DropdownMenu.Item>
                  <DropdownMenu.Separator className="m-sep" />
                  <DropdownMenu.Item className="mi danger" onSelect={() => onChange(sections.filter((x) => x.id !== s.id))}><Trash2 size={16} />Delete section</DropdownMenu.Item>
                </DropdownMenu.Content></DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
            <div className="sect-b">{s.type === 'text' ? <Note s={s} set={(p) => set(s.id, p)} cardTitle={cardTitle} readOnly={readOnly} />
              : s.type === 'table' ? <TableSection s={s} set={(p) => set(s.id, p)} cardTitle={cardTitle} readOnly={readOnly} />
              : <SectionEditor s={s} set={(p) => set(s.id, p)} />}</div>
          </div>
        );
      })}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild><button className="btn addsec" style={{ order: 9999 }}><Plus size={14} />Add section</button></DropdownMenu.Trigger>
        <DropdownMenu.Portal><DropdownMenu.Content className="menu addmenu" align="center" sideOffset={4}>
          {extra.map((x) => <DropdownMenu.Item key={x.key} className="mi" onSelect={x.add}><x.icon size={16} />{x.label}{x.hint && <span className="end">{x.hint}</span>}</DropdownMenu.Item>)}
          {extra.length > 0 && <DropdownMenu.Separator className="m-sep" />}
          {(Object.keys(SECTION_TYPES) as Section['type'][]).map((t) => {
            const Icon = SECTION_TYPES[t].icon;
            return <DropdownMenu.Item key={t} className="mi" onSelect={() => onChange([...sections, { id: uid(), type: t, title: SECTION_TYPES[t].label, ...((t === 'checklist' || t === 'points') && { items: [] }), ...(t === 'points' && { marker: 'dot' as Marker }), ...(pinned < DEFAULT_SHOWN && { pinned: true }) }])}><Icon size={16} />{SECTION_TYPES[t].label}</DropdownMenu.Item>;
          })}
        </DropdownMenu.Content></DropdownMenu.Portal>
      </DropdownMenu.Root>
    </>
  );
}

function SectionEditor({ s, set }: { s: Section; set: (p: Partial<Section>) => void }) {
  if (s.type === 'link') return (
    <div className="fields">
      <label><span>Title</span><input className="input" value={s.text ?? ''} placeholder="Shown on the card" onChange={(e) => set({ text: e.target.value })} /></label>
      <label><span>Link</span><input className="input" type="url" value={s.url ?? ''} placeholder="https://" onChange={(e) => set({ url: e.target.value })} /></label>
      {s.url && !/^https?:\/\//i.test(s.url.trim()) && <p className="hint">Links need to start with https:// or http://</p>}
    </div>
  );
  if (s.type === 'points') return <Points s={s} set={set} />;
  if (s.type !== 'checklist') return <textarea className={`notes${s.type === 'quote' ? ' quote' : ''}`} value={s.text ?? ''} placeholder={s.type === 'quote' ? 'Paste the passage' : 'Write something…'} onChange={(e) => set({ text: e.target.value })} />;
  const items = s.items ?? [];
  const setItems = (next: typeof items) => set({ items: next });
  return (
    <div className="checklist">
      {items.map((it, i) => (
        <div key={it.id} className={`chk${it.done ? ' done' : ''}`}>
          <input type="checkbox" aria-label={`Done: ${it.text || `item ${i + 1}`}`} checked={it.done} onChange={(e) => setItems(items.map((x) => (x.id === it.id ? { ...x, done: e.target.checked } : x)))} />
          <input className="bare" value={it.text} aria-label={`Item ${i + 1}`} ref={focusOnce(fresh, it.id)} onChange={(e) => setItems(items.map((x) => (x.id === it.id ? { ...x, text: e.target.value } : x)))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); const next = [...items]; next.splice(i + 1, 0, newItem()); setItems(next); }
              if (e.key === 'Backspace' && !it.text) { e.preventDefault(); setItems(items.filter((x) => x.id !== it.id)); }
            }} />
        </div>
      ))}
      <button className="btn sm add-item" onClick={() => setItems([...items, newItem()])}><Plus size={14} />Add item</button>
    </div>
  );
}

function Points({ s, set }: { s: Section; set: (p: Partial<Section>) => void }) {
  const items = s.items ?? [];
  const marker = s.marker ?? 'dot';
  const setItems = (next: typeof items) => set({ items: next });
  return (
    <div className="checklist">
      <div className="markers" role="radiogroup" aria-label="Marker">
        {(Object.keys(MARKERS) as Marker[]).map((m) => (
          <Tip key={m} label={MARKERS[m]}><button role="radio" aria-checked={marker === m} aria-label={MARKERS[m]} className={marker === m ? 'on' : ''} onClick={() => set({ marker: m })}>
            {m === 'none' ? <span className="mk-none-icon">Aa</span> : <MarkerGlyph marker={m} i={0} size={13} />}</button></Tip>
        ))}
      </div>
      {items.map((it, i) => (
        <div key={it.id} className="pt">
          <MarkerGlyph marker={marker} i={i} />
          <input className="bare" value={it.text} aria-label={`Point ${i + 1}`} ref={focusOnce(fresh, it.id)} onChange={(e) => setItems(items.map((x) => (x.id === it.id ? { ...x, text: e.target.value } : x)))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); const next = [...items]; next.splice(i + 1, 0, newItem()); setItems(next); }
              if (e.key === 'Backspace' && !it.text) { e.preventDefault(); setItems(items.filter((x) => x.id !== it.id)); }
            }} />
        </div>
      ))}
      <button className="btn sm add-item" onClick={() => setItems([...items, newItem()])}><Plus size={14} />Add point</button>
    </div>
  );
}
