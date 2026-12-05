'use client';
import { useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent } from 'react';
import { Crop, ImagePlus, Maximize2, RefreshCw, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { frameStyle, type ImageFrame, type Shape } from '@/lib/types';
import { SAFE_IMAGE_TYPES } from '@/lib/quota';
import { Spinner } from './ui';

/** The picture on an image card: drop, paste or pick a file to add one, or replace the one that's there. */
export function ImageDrop({ src, alt, readOnly, upload, onView, frame, onFrame, shape = 'card', aspect }: {
  src?: string; alt: string; readOnly?: boolean; onView?: () => void;
  /** How the picture sits in the card or disc. Without onFrame there is no Adjust button. */
  frame?: ImageFrame; onFrame?: (f: ImageFrame | undefined) => void; shape?: Shape; aspect?: number;
  upload: (file: File, onProgress: (fraction: number) => void) => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  async function take(file?: File) {
    if (!file || readOnly) return;
    if (!SAFE_IMAGE_TYPES.includes(file.type)) { setError('Use a JPEG, PNG, WebP or GIF image.'); return; }
    setError(''); setProgress(0);
    try { await upload(file, setProgress); onFrame?.(undefined); setAdjusting(false); } catch (e) { setError((e as Error).message); } finally { setProgress(null); }
  }

  const busy = progress !== null;
  return (
    <div className={`imgdrop${src ? ' has' : ''}${over ? ' over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}
      onPaste={(e) => { const f = [...e.clipboardData.files][0]; if (f) { e.preventDefault(); void take(f); } }}>
      {src && !adjusting && (onView ? <button className="imgdrop-view" onClick={onView} aria-label="View full size"><img src={src} alt={alt} /></button> : <img src={src} alt={alt} />)}
      {busy ? <span className="imgdrop-busy" role="status"><Spinner size={16} />Uploading… {Math.round(progress * 100)}%</span>
        : src && !adjusting ? <span className="imgdrop-acts">
            {onView && <button className="btn sec sm" onClick={onView}><Maximize2 size={14} />View</button>}
            {!readOnly && onFrame && !adjusting && <button className="btn sec sm" onClick={() => setAdjusting(true)}><Crop size={14} />Adjust</button>}
            {!readOnly && <button className="btn sec sm" onClick={() => input.current?.click()}><RefreshCw size={14} />Replace</button>}
          </span>
        : !src && !readOnly && (
          <button className="imgdrop-empty" onClick={() => input.current?.click()}><ImagePlus size={22} /><b>Upload an image</b><span>or drop or paste one here · JPEG, PNG, WebP or GIF</span></button>)}
      {src && adjusting && onFrame && <FrameEditor src={src} frame={frame} shape={shape} aspect={aspect} onChange={onFrame} onDone={() => setAdjusting(false)} />}
      {error && <p className="imgdrop-err" role="alert">{error}</p>}
      <input ref={input} type="file" accept={SAFE_IMAGE_TYPES.join(',')} hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v * 10) / 10;
const NONE: ImageFrame = { x: 50, y: 50, zoom: 1 };

/**
 * Pick what the shape shows: drag to move the picture, zoom with the slider or the scroll wheel.
 * The preview has the node's own shape, so what you see here is what the board shows.
 */
function FrameEditor({ src, frame, shape, aspect, onChange, onDone }: {
  src: string; frame?: ImageFrame; shape: Shape; aspect?: number; onChange: (f: ImageFrame | undefined) => void; onDone: () => void;
}) {
  const f = frame ?? NONE;
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const drag = useRef<{ px: number; py: number; f: ImageFrame } | null>(null);
  const [dragging, setDragging] = useState(false);
  const round1 = shape === 'circle' || shape === 'square';
  const ratio = round1 ? 1 : clamp(aspect ?? 224 / 120, 0.5, 4);
  const w = round1 ? 200 : 300, h = Math.round(w / ratio);
  const set = (n: ImageFrame) => onChange(n.x === 50 && n.y === 50 && n.zoom === 1 ? undefined : { x: round(n.x), y: round(n.y), zoom: Math.round(n.zoom * 100) / 100 });

  // How far the picture can travel, in pixels, at this zoom: its covering size minus the box.
  const travel = (z: number) => {
    const el = img.current;
    const nr = el && el.naturalWidth ? el.naturalWidth / el.naturalHeight : ratio;
    const cw = Math.max(w, h * nr), ch = Math.max(h, w / nr);
    return { x: cw * z - w, y: ch * z - h };
  };
  const down = (e: RPointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { px: e.clientX, py: e.clientY, f }; setDragging(true); };
  const move = (e: RPointerEvent) => {
    const d = drag.current; if (!d) return;
    const t = travel(d.f.zoom);
    set({ ...d.f,
      x: t.x > 0.5 ? clamp(d.f.x - ((e.clientX - d.px) / t.x) * 100, 0, 100) : d.f.x,
      y: t.y > 0.5 ? clamp(d.f.y - ((e.clientY - d.py) / t.y) * 100, 0, 100) : d.f.y });
  };
  const up = () => { drag.current = null; setDragging(false); };
  const zoom = (z: number) => set({ ...f, zoom: clamp(z, 1, 4) });

  return (
    <div className="imgdrop-adj">
      <div ref={box} className={`frame-box fb-${shape}${dragging ? ' dragging' : ''}`} style={{ width: w, height: h }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={(e) => zoom(f.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06))}
        role="application" aria-label="Drag to move the picture">
        <img ref={img} src={src} alt="" draggable={false} style={frameStyle(f)} />
        {!dragging && <span className="frame-hint">Drag to move</span>}
      </div>
      <label className="frame-zoom"><ZoomOut size={15} />
        <input type="range" min={1} max={4} step={0.01} value={f.zoom} aria-label="Zoom" onChange={(e) => zoom(+e.target.value)} />
        <ZoomIn size={15} /></label>
      <div className="frame-acts">
        <button className="btn sec sm" onClick={() => onChange(undefined)} disabled={!frame}><RotateCcw size={14} />Reset</button>
        <button className="btn pri sm" onClick={onDone}>Done</button>
      </div>
    </div>
  );
}
