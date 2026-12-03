'use client';
import { Crosshair, ImagePlus } from 'lucide-react';
import { useBoard } from '@/lib/store';
import { KINDS, type CardNode, type Kind } from '@/lib/types';
import { StatusBadge } from './board';

export function Outline({ onShow, onOpen }: { onShow: (id: string) => void; onOpen: (id: string) => void }) {
  const nodes = useBoard((s) => s.nodes);
  const edges = useBoard((s) => s.edges);
  // Board reading order: top-to-bottom, then left-to-right.
  const sorted = [...nodes].sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
  const groups = (Object.keys(KINDS) as Kind[]).map((k) => [k, sorted.filter((n) => n.data.kind === k)] as const).filter(([, list]) => list.length);
  const links = new Map<string, number>();
  for (const e of edges) for (const id of [e.source, e.target]) links.set(id, (links.get(id) ?? 0) + 1);
  if (!nodes.length) return <div className="empty-view">No cards yet. Press <kbd className="kbd">N</kbd> to add one.</div>;
  return (
    <div className="outline">
      <table className="otable">
        <thead><tr><th style={{ width: '46%' }}>Card</th><th>Status or summary</th><th>Tags</th><th>Connections</th><th><span className="sr-only">Actions</span></th></tr></thead>
        {groups.map(([kind, list]) => {
          const Icon = KINDS[kind].icon;
          return (
            <tbody key={kind}>
              <tr className="ogrp"><th colSpan={5} scope="colgroup">{KINDS[kind].label}<span>{list.length}</span></th></tr>
              {list.map((n) => {
                const c = links.get(n.id) ?? 0;
                return (
                  <tr key={n.id} onDoubleClick={() => onOpen(n.id)}>
                    <td><button className="onm" onClick={() => onOpen(n.id)}><Icon size={16} /><span className="ell">{n.data.title || 'Untitled'}</span></button></td>
                    <td>{n.data.status ? <StatusBadge status={n.data.status} /> : <span className="ell muted">{n.data.summary || '—'}</span>}</td>
                    <td><span className="otags">{n.data.tags?.length ? n.data.tags.map((t) => <span key={t} className="chip">{t}</span>) : <span className="muted">—</span>}</span></td>
                    <td className="muted">{c ? `${c} connection${c > 1 ? 's' : ''}` : '—'}</td>
                    <td><button className="btn sm act" onClick={() => onShow(n.id)}><Crosshair size={14} />Show on board</button></td>
                  </tr>
                );
              })}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

export function Gallery({ onOpen, onUpload }: { onOpen: (index: number) => void; onUpload: () => void }) {
  const images = useBoard((s) => s.nodes).filter((n): n is CardNode => n.data.kind === 'image' && !!n.data.src);
  if (!images.length) return (
    <div className="empty-view">
      <p>Images you add to the board appear here.</p>
      <button className="btn sec" onClick={onUpload}><ImagePlus size={16} />Upload images</button>
    </div>
  );
  return (
    <div className="gallery">
      {images.map((n, i) => (
        <button key={n.id} className="gt" onClick={() => onOpen(i)}>
          <span className="gt-img"><img src={n.data.src} alt={n.data.summary || n.data.title} loading="lazy" /></span>
          <span className="gt-n">{n.data.title}</span>
          {n.data.summary && <span className="gt-m">{n.data.summary}</span>}
        </button>
      ))}
    </div>
  );
}
