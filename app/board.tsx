'use client';
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Background, BackgroundVariant, ConnectionMode, Handle, MiniMap, MarkerType, NodeResizer, Position, ReactFlow,
  useReactFlow, type Edge, type NodeProps, type XYPosition,
} from '@xyflow/react';
import { AlertTriangle, Check, ExternalLink, ImagePlus, CircleCheck, CircleHelp, Flag, Lightbulb, Images, Link2, Map as MapIcon, MapPin } from 'lucide-react';
import { goToStart, useBoard } from '@/lib/store';
import { notePlain } from '@/lib/note-text';
import { MarkerGlyph } from './marker';
import { filterCount, matches, type Filter } from '@/lib/filter';
import { mapUrl } from '@/lib/card-templates';
import { KINDS, STATUSES, cardImages, frameStyle, type CardData, type CardNode, type Section, type Status, EDGE_COLORS, type EdgeData } from '@/lib/types';

export const STATUS_ICON = { verified: CircleCheck, alleged: AlertTriangle, hypothesis: Lightbulb, question: CircleHelp };
export function StatusBadge({ status }: { status: Status }) {
  const Icon = STATUS_ICON[status];
  return <span className={`st st-${status}`}><Icon size={13} />{STATUSES[status]}</span>;
}

// Sections the user chose to show on the card face.
/** Only web links open; anything else (javascript:, data:) is shown as text. */
const safeUrl = (u?: string) => (u && /^https?:\/\//i.test(u.trim()) ? u.trim() : undefined);
const hostOf = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0];

/** A link on a card. It opens in a new tab and never selects, drags or pans the board. */
export function LinkChip({ s, compact, iconOnly }: { s: Section; compact?: boolean; iconOnly?: boolean }) {
  const url = safeUrl(s.url);
  if (!url) return null;
  const label = s.text?.trim() || hostOf(url);
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <a className={`lnk-chip nodrag nopan${compact ? ' compact' : ''}${iconOnly ? ' icon' : ''}`} href={url} target="_blank" rel="noopener noreferrer" title={`${label} · ${url}`} aria-label={iconOnly ? `Open ${label}` : undefined}
      onClick={stop} onMouseDown={stop} onPointerDown={stop} onDoubleClick={stop}>
      <Link2 size={13} />{!iconOnly && <><span>{label}</span><ExternalLink size={12} className="ext" /></>}
    </a>
  );
}
/** Where a card is: the place name, opening the map link when there is one. */
function LocationChip({ d, compact, iconOnly }: { d: CardData; compact?: boolean; iconOnly?: boolean }) {
  const url = mapUrl(d.map);
  const name = d.location?.trim();
  if (!url) return name && !iconOnly ? <div className="card-loc"><MapPin size={13} /><span>{name}</span></div> : null;
  const label = name || 'Open map';
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <a className={`lnk-chip loc nodrag nopan${compact ? ' compact' : ''}${iconOnly ? ' icon' : ''}`} href={url} target="_blank" rel="noopener noreferrer" title={`${label} · open in maps`} aria-label={iconOnly ? `Open ${d.title || label} in maps` : undefined}
      onClick={stop} onMouseDown={stop} onPointerDown={stop} onDoubleClick={stop}>
      <MapIcon size={13} />{!iconOnly && <><span>{label}</span><ExternalLink size={12} className="ext" /></>}
    </a>
  );
}
const pinnedLinks = (d: { sections?: Section[] }) => (d.sections ?? []).filter((x) => x.pinned && x.type === 'link' && safeUrl(x.url));

function Pinned({ s }: { s: Section }) {
  if (s.type === 'checklist') {
    const items = s.items ?? [];
    return <div className="pin"><span className="pin-t">{s.title} · {items.filter((i) => i.done).length}/{items.length}</span>
      {items.slice(0, 4).map((i) => <span key={i.id} className={`pin-i${i.done ? ' done' : ''}`}><span className={`mini-cb${i.done ? ' on' : ''}`}>{i.done && <Check size={9} strokeWidth={3} />}</span>{i.text}</span>)}</div>;
  }
  if (s.type === 'points') {
    const items = (s.items ?? []).filter((i) => i.text);
    return items.length ? <div className="pin"><span className="pin-t">{s.title}</span>
      {items.slice(0, 5).map((i, n) => <span key={i.id} className="pin-i"><MarkerGlyph marker={s.marker} i={n} size={11} />{i.text}</span>)}
      {items.length > 5 && <span className="pin-more">+{items.length - 5} more</span>}</div> : null;
  }
  if (s.type === 'table') {
    const [head, ...body] = s.rows ?? [];
    return head ? <div className="pin"><span className="pin-t">{s.title} · {body.length} row{body.length === 1 ? '' : 's'}</span><span className="pin-x pin-tbl">{head.filter(Boolean).join(' · ')}</span></div> : null;
  }
  if (s.type === 'link') return safeUrl(s.url) ? <div className="pin pin-link"><LinkChip s={s} /></div> : null;
  const text = s.type === 'quote' ? s.text : notePlain(s.text);
  return text ? <div className="pin"><span className="pin-t">{s.title}</span><span className={s.type === 'quote' ? 'pin-q' : 'pin-x'}>{text}</span></div> : null;
}

const fmtDate = (d?: string) => d && new Date(`${d}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

const initials = (t: string) => t.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const sides = [['t', Position.Top], ['r', Position.Right], ['b', Position.Bottom], ['l', Position.Left]] as const;

// On a resized card the summary takes the remaining height; clamp it to the lines that fit there.
function useFitLines(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!active) { el.style.webkitLineClamp = ''; return; }
    const fit = () => { el.style.webkitLineClamp = String(Math.max(1, Math.floor(el.clientHeight / Number.parseFloat(getComputedStyle(el).lineHeight)))); };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [active]);
  return ref;
}

const CardView = memo(function CardView({ id, data, selected }: NodeProps<CardNode>) {
  const sized = useBoard((st) => !!st.nodes.find((n) => n.id === id)?.height); // set only by resizing
  const fitRef = useFitLines(sized);
  const Icon = KINDS[data.kind].icon;
  const shape = data.shape ?? 'card';
  // The picture shown on the board: none when the card keeps its pictures in the panel only.
  const pic = data.hideImage ? undefined : data.src;
  const count = cardImages(data).length;
  const handles = <>{sides.map(([id, pos]) => <Handle key={id} id={id} type="source" position={pos} />)}{data.start && <span className="start-tag"><Flag size={12} />Start here</span>}</>;

  // The caption hangs below the shape, so the bottom connection point sits under the caption instead of under the shape.
  if (shape === 'circle' || shape === 'square') return (
    <div className={`node-c ${shape}`}>
      {sides.filter(([id]) => id !== 'b').map(([id, pos]) => <Handle key={id} id={id} type="source" position={pos} />)}
      {data.start && <span className="start-tag"><Flag size={12} />Start here</span>}
      {/* People and organisations: the photo or logo if there is one, otherwise initials. */}
      <div className={`disc tint-${data.color ?? 'none'}${pic ? ' photo' : ''}`}>
        {pic ? <span className="disc-clip"><img src={data.src} alt="" loading="lazy" draggable={false} style={frameStyle(data.frame)} /></span> : initials(data.title) || <Icon size={20} />}
        {data.status && <span className={`disc-st s-${data.status}`} aria-hidden="true" />}
      </div>
      <div className="node-c-label"><div className={`nm${data.title ? "" : " untitled"}`}><span>{data.title || "Untitled"}</span></div>
        {(data.summary || data.date) && <div className="sub"><span>{data.summary || fmtDate(data.date)}</span></div>}
        {data.status && <div className="c-st"><StatusBadge status={data.status} /></div>}
        {(mapUrl(data.map) || pinnedLinks(data).length > 0) && <div className="c-links"><LocationChip d={data} compact iconOnly={pinnedLinks(data).length > 0} />{pinnedLinks(data).map((x) => <LinkChip key={x.id} s={x} compact />)}</div>}
        <Handle id="b" type="source" position={Position.Bottom} /></div>
    </div>
  );
  // Labels: name, a status dot and a link icon. The summary shows on hover.
  if (shape === 'pill') return (
    <div className={`node-p tint-${data.color ?? 'none'}`} title={data.summary || undefined}>{handles}<Icon size={16} />{data.title || 'Untitled'}
      {data.status && <span className={`p-st s-${data.status}`} role="img" aria-label={STATUSES[data.status]} />}
      <LocationChip d={data} iconOnly />{pinnedLinks(data).slice(0, mapUrl(data.map) ? 0 : 1).map((x) => <LinkChip key={x.id} s={x} iconOnly />)}</div>
  );

  return (
    <div className={`card tint-${data.color ?? 'none'}${sized ? ' sized' : ''}`}>
      <NodeResizer isVisible={selected} minWidth={160} minHeight={72} lineClassName="rs-line" handleClassName="rs-handle" />
      {handles}
      {(data.kind === 'image' || data.src !== undefined) && !data.hideImage && (data.src
        ? <div className="card-img"><img src={data.src} alt={data.summary || data.title} loading="lazy" draggable={false} style={frameStyle(data.frame)} />
            {count > 1 && <span className="card-img-n" title={`${count} pictures`}><Images size={12} />{count}</span>}</div>
        : <div className="card-img empty"><ImagePlus size={20} />Add an image</div>)}
      {/* Top line: the kind of card, then what matters most about it: its status and its date. Everything below shares one left edge. */}
      <div className="card-top"><span className="card-ico"><Icon size={13} /></span>
        {data.status && <StatusBadge status={data.status} />}
        {(data.date || data.published) ? <span className="card-when">{fmtDate(data.date || data.published)}</span>
          : !data.status && <span className="card-kind">{KINDS[data.kind].label}</span>}</div>
      <div className="card-t">{data.title || 'Untitled'}</div>
      {data.hideImage && count > 0 && <div className="card-pics"><Images size={13} />{count === 1 ? '1 picture' : `${count} pictures`}</div>}
      {(data.location?.trim() || mapUrl(data.map)) && <div className="card-locs"><LocationChip d={data} compact /></div>}
      {data.excerpt ? <div className="card-q" ref={fitRef}>“{data.excerpt}”{data.reference && ` ${data.reference}`}</div>
        : data.summary && data.kind !== 'image' ? <div className="card-s" ref={fitRef}>{data.summary}</div> : null}
      {data.sections?.filter((x) => x.pinned).sort((a, b) => (data.order?.indexOf(`s:${a.id}`) ?? 0) - (data.order?.indexOf(`s:${b.id}`) ?? 0)).map((x) => <Pinned key={x.id} s={x} />)}
    </div>
  );
});
const nodeTypes = { card: CardView };

const edgeDefaults: Partial<Edge> = { labelBgPadding: [6, 3], labelBgBorderRadius: 10, labelShowBg: true };
const edgeLook = (e: Edge) => {
  const d = (e.data ?? {}) as EdgeData;
  const color = EDGE_COLORS[d.color ?? 'none'] ?? EDGE_COLORS.none;
  const head = { type: MarkerType.Arrow, width: 16, height: 16, color };
  return {
    markerEnd: d.arrows === 'none' ? undefined : head,
    markerStart: d.arrows === 'both' ? head : undefined,
    style: { stroke: color, strokeDasharray: d.line === 'dashed' ? '6 5' : undefined },
  };
};

export function Board({ readOnly, query, filter, tool = 'select', onOpen, onAddAt, onDropFiles, onDelete, children }: {
  readOnly?: boolean; query: string; filter: Filter; tool?: 'select' | 'pan';
  onOpen: () => void;
  onAddAt: (p: XYPosition) => void;
  onDropFiles: (files: File[], p: XYPosition) => void;
  onDelete: (count: number) => void;
  children?: React.ReactNode;
}) {
  const { nodes, edges, onNodesChange, onEdgesChange, onConnect } = useBoard();
  const rf = useReactFlow();

  // Search and filters dim (or hide) non-matching cards in place.
  const filtering = !!query.trim() || filterCount(filter) > 0;
  const shownNodes = useMemo(() => nodes.map((n) => ({ ...n, className: !filtering ? '' : matches(n, filter, query) ? 'match' : filter.hide ? 'dim gone' : 'dim' })), [nodes, query, filter, filtering]);
  const dimmed = new Set(shownNodes.filter((n) => n.className === 'dim').map((n) => n.id));
  const shownEdges = edges.map((e) => ({ ...edgeDefaults, ...e, ...edgeLook(e), className: dimmed.has(e.source) || dimmed.has(e.target) ? (filter.hide ? 'dim gone' : 'dim') : '' }));

  return (
    <div className={`board${tool === 'pan' ? ' pan' : ''}`} onDoubleClick={(e) => !readOnly && (e.target as Element).classList.contains('react-flow__pane') && onAddAt(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
      const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
      if (!files.length || readOnly) return;
      e.preventDefault();
      onDropFiles(files, rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
    }}>
      <ReactFlow
        nodes={shownNodes} edges={shownEdges} nodeTypes={nodeTypes}
        onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
        onConnect={(c) => { onConnect(c); onOpen(); }}
        connectionMode={ConnectionMode.Loose}
        onConnectEnd={(e, s) => {
          // Dropping anywhere on a card connects to the side facing the source.
          const target = (e.target as Element).closest('.react-flow__node')?.getAttribute('data-id');
          if (s.isValid || !s.fromNode || !target || target === s.fromNode.id) return;
          const dx = rf.getNode(target)!.position.x - s.fromNode.position.x;
          onConnect({ source: s.fromNode.id, sourceHandle: s.fromHandle?.id ?? null, target, targetHandle: dx >= 0 ? 'l' : 'r' });
          onOpen();
        }}
        onNodeClick={onOpen} onEdgeClick={onOpen} onNodeDoubleClick={onOpen} onEdgeDoubleClick={onOpen}
        // A real hand moves the pointer a pixel or two while clicking; still count that as a click, not a drag.
        nodeClickDistance={4} nodeDragThreshold={4} paneClickDistance={4}
        zoomOnDoubleClick={false} panOnScroll selectionOnDrag={tool === 'select'} panOnDrag={tool === 'pan' ? true : [1]}
        onDelete={({ nodes: n, edges: e }) => onDelete(n.length + e.length)}
        deleteKeyCode={readOnly ? null : ['Backspace', 'Delete']}
        nodesDraggable={!readOnly} nodesConnectable={!readOnly} multiSelectionKeyCode="Shift"
        onInit={(inst) => goToStart(inst, 0) || inst.fitView({ maxZoom: 1, padding: 0.15 })} minZoom={0.2} maxZoom={2}
        onlyRenderVisibleElements={nodes.length > 300}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={2.4} color="var(--dot)" />
        <MiniMap className="minimap" position="bottom-right" pannable zoomable ariaLabel="Board overview" nodeBorderRadius={4} nodeStrokeWidth={0} />
        {children}
      </ReactFlow>
    </div>
  );
}
