'use client';
import { useState } from 'react';
import { ContextMenu } from 'radix-ui';
import { useReactFlow, type XYPosition } from '@xyflow/react';
import { ArrowLeftRight, Copy, Flag, Minimize2, Image as ImageIcon, Maximize, PanelRight, Plus, Scan, SquareDashedMousePointer, Trash2 } from 'lucide-react';
import { useBoard } from '@/lib/store';
import { ARROWS, COLORS, KINDS, LINES, SECTION_TYPES, SHAPES, STATUSES, type CardData, type EdgeData, type Kind, type Section, type Status } from '@/lib/types';

type Target = { type: 'node' | 'edge' | 'pane'; id?: string; at: XYPosition };

/** Right-click menu whose items depend on what was clicked: a card, a connection or the empty board. */
export function BoardMenu({ readOnly, children, onOpen, onAdd, onUpload, onDuplicate }: {
  readOnly?: boolean;
  children: React.ReactNode;
  onOpen: () => void;
  onAdd: (kind: Kind, at: XYPosition) => void;
  onUpload: () => void;
  onDuplicate: (ids: string[]) => void;
}) {
  const rf = useReactFlow();
  const [t, setT] = useState<Target>({ type: 'pane', at: { x: 0, y: 0 } });
  const board = useBoard();
  if (readOnly) return <div className="menu-area">{children}</div>;

  function onContextMenu(e: React.MouseEvent) {
    const el = e.target as Element;
    const at = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    const nodeId = el.closest('.react-flow__node')?.getAttribute('data-id');
    const edgeId = el.closest('.react-flow__edge')?.getAttribute('data-id') ?? el.closest('.react-flow__edgelabel-renderer [data-id]')?.getAttribute('data-id');
    if (nodeId) {
      if (!board.nodes.find((n) => n.id === nodeId)?.selected) board.select([nodeId]);
      setT({ type: 'node', id: nodeId, at });
    } else if (edgeId) {
      useBoard.setState({ nodes: board.nodes.map((n) => ({ ...n, selected: false })), edges: board.edges.map((x) => ({ ...x, selected: x.id === edgeId })) });
      setT({ type: 'edge', id: edgeId, at });
    } else setT({ type: 'pane', at });
  }

  const selected = board.nodes.filter((n) => n.selected);
  const ids = selected.map((n) => n.id);
  const many = ids.length > 1;
  const node = board.nodes.find((n) => n.id === t.id);
  const updateAll = (patch: Partial<CardData>) => ids.forEach((id) => board.updateNode(id, patch));
  const sub = (label: string, items: [string, string][], pick: (k: string) => void, current?: string) => (
    <ContextMenu.Sub>
      <ContextMenu.SubTrigger className="mi">{label}<span className="end">›</span></ContextMenu.SubTrigger>
      <ContextMenu.Portal><ContextMenu.SubContent className="menu" sideOffset={4}>
        {items.map(([k, v]) => <ContextMenu.Item key={k} className="mi" onSelect={() => pick(k)}>{v}{current === k && <span className="end">✓</span>}</ContextMenu.Item>)}
      </ContextMenu.SubContent></ContextMenu.Portal>
    </ContextMenu.Sub>
  );
  const item = (Icon: typeof Plus, label: string, run: () => void, hint?: string, danger?: boolean) => (
    <ContextMenu.Item className={`mi${danger ? ' danger' : ''}`} onSelect={run}><Icon size={16} />{label}{hint && <span className="end">{hint}</span>}</ContextMenu.Item>
  );

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild><div className="menu-area" onContextMenu={onContextMenu}>{children}</div></ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="menu">
          {t.type === 'node' && node && <>
            {many && <ContextMenu.Label className="m-label">{ids.length} cards selected</ContextMenu.Label>}
            {!many && item(PanelRight, 'Open', onOpen, '↵')}
            {item(Copy, 'Duplicate', () => onDuplicate(ids), '⌘D')}
            {selected.some((n) => n.height) && item(Minimize2, 'Reset size', () => board.resetSize(ids))}
            {!many && item(Flag, node.data.start ? 'Remove start' : 'Set as start', () => board.setStart(node.data.start ? null : node.id))}
            <ContextMenu.Separator className="m-sep" />
            {!many && sub('Type', Object.entries(KINDS).map(([k, v]) => [k, v.label]), (k) => updateAll({ kind: k as Kind, status: k === 'claim' ? node.data.status ?? 'question' : undefined }), node.data.kind)}
            {!many && node.data.kind === 'claim' && sub('Status', Object.entries(STATUSES), (k) => updateAll({ status: k as Status }), node.data.status)}
            {sub('Shape', Object.entries(SHAPES), (k) => updateAll({ shape: k as CardData['shape'] }), many ? undefined : node.data.shape ?? 'card')}
            {sub('Colour', Object.entries(COLORS), (k) => updateAll({ color: k as CardData['color'] }), many ? undefined : node.data.color ?? 'none')}
            {!many && sub('Add section', Object.entries(SECTION_TYPES).map(([k, v]) => [k, v.label]), (k) => {
              const s: Section = { id: crypto.randomUUID().slice(0, 8), type: k as Section['type'], title: SECTION_TYPES[k as Section['type']].label, ...(k === 'checklist' && { items: [] }) };
              board.updateNode(node.id, { sections: [...(node.data.sections ?? []), s] });
              onOpen();
            })}
            <ContextMenu.Separator className="m-sep" />
            {item(Scan, many ? 'Zoom to selection' : 'Zoom to card', () => rf.fitView({ nodes: ids.map((id) => ({ id })), maxZoom: 1.2, duration: 300 }), '⇧2')}
            {item(Trash2, many ? `Delete ${ids.length} cards` : 'Delete', () => board.onNodesChange(ids.map((id) => ({ type: 'remove', id }))), '⌫', true)}
          </>}

          {t.type === 'edge' && t.id && <>
            {item(PanelRight, 'Edit label', onOpen, '↵')}
            {item(ArrowLeftRight, 'Swap direction', () => board.swapEdge(t.id!))}
            {(() => {
              const e = board.edges.find((x) => x.id === t.id);
              const d = (e?.data ?? {}) as EdgeData;
              return e && <>
                {sub('Colour', Object.entries(COLORS), (k) => board.styleEdge(e.id, { color: k as EdgeData['color'] }), d.color ?? 'none')}
                {sub('Arrows', Object.entries(ARROWS), (k) => board.styleEdge(e.id, { arrows: k as EdgeData['arrows'] }), d.arrows ?? 'end')}
                {sub('Line', Object.entries(LINES), (k) => board.styleEdge(e.id, { line: k as EdgeData['line'] }), d.line ?? 'solid')}
              </>;
            })()}
            <ContextMenu.Separator className="m-sep" />
            {item(Trash2, 'Delete connection', () => board.onEdgesChange([{ type: 'remove', id: t.id! }]), '⌫', true)}
          </>}

          {t.type === 'pane' && <>
            {item(Plus, 'New note here', () => onAdd('note', t.at), 'N')}
            {sub('New card here', Object.entries(KINDS).filter(([k]) => k !== 'image').map(([k, v]) => [k, v.label]), (k) => onAdd(k as Kind, t.at))}
            {item(ImageIcon, 'Upload images…', onUpload, '⌘U')}
            <ContextMenu.Separator className="m-sep" />
            {item(SquareDashedMousePointer, 'Select all', () => board.select(board.nodes.map((n) => n.id)), '⌘A')}
            {item(Maximize, 'Fit board to screen', () => rf.fitView({ maxZoom: 1, padding: 0.15, duration: 300 }), '⇧1')}
            {item(Scan, 'Zoom to 100%', () => rf.zoomTo(1, { duration: 200 }), '⇧0')}
          </>}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
