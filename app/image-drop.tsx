'use client';
import { useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent } from 'react';
import { Crop, Eye, EyeOff, ImagePlus, Maximize2, Plus, RefreshCw, RotateCcw, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { frameStyle, type CardImage, type ImageFrame, type Shape } from '@/lib/types';
import { SAFE_IMAGE_TYPES } from '@/lib/quota';
import { Spinner } from './ui';

/**
 * A card's pictures. The first is the one shown on the card; the strip below switches between them.
 * Drop, paste or pick files to add more, make another one the shown picture, or keep them off the board.
 */
export function ImageDrop({ images, hidden, alt, readOnly, upload, onChange, onHidden, onView, shape = 'card', aspect }: {
  images: CardImage[]; hidden?: boolean; alt: string; readOnly?: boolean;
  upload: (file: File, onProgress: (fraction: number) => void) => Promise<string>;
  /** The new list, the shown picture first. */
  onChange: (list: CardImage[]) => void; onHidden?: (hidden: boolean) => void;
  onView?: (index: number) => void; shape?: Shape; aspect?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const replacing = useRef<number | null>(null);
  const latest = useRef(images);
  latest.current = images;
  const [progress, setProgress] = useState<{ n: number; of: number; f: number } | null>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [picked, setPicked] = useState(0);
  const sel = Math.min(picked, Math.max(0, images.length - 1));
  const cur = images[sel];

  async function take(files: File[]) {
    if (!files.length || readOnly) return;
    const ok = files.filter((f) => SAFE_IMAGE_TYPES.includes(f.type));
    setError(ok.length < files.length ? 'Some files were skipped. Use JPEG, PNG, WebP or GIF images.' : '');
    const at = replacing.current; replacing.current = null;
    for (const [n, file] of ok.entries()) {
      setProgress({ n: n + 1, of: ok.length, f: 0 });
      try {
        const src = await upload(file, (f) => setProgress({ n: n + 1, of: ok.length, f }));
        const list = latest.current;
        if (at !== null && n === 0 && list[at]) { onChange(list.map((x, i) => (i === at ? { src } : x))); setPicked(at); }
        else { onChange([...list, { src }]); setPicked(list.length); }
        setAdjusting(false);
      } catch (e) { setError((e as Error).message); break; }
    }
    setProgress(null);
  }
  const pick = (replace: number | null) => { replacing.current = replace; input.current?.click(); };
  const move = (from: number) => { const list = [...images]; const [x] = list.splice(from, 1); onChange([x, ...list]); setPicked(0); };
  const remove = (at: number) => { onChange(images.filter((_, i) => i !== at)); setPicked(Math.max(0, at - 1)); setAdjusting(false); };

  const busy = progress !== null;
  const many = images.length > 1;
  return (
    <div className={`imgdrop${cur ? ' has' : ''}${over ? ' over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void take([...e.dataTransfer.files]); }}
      onPaste={(e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); void take(f); } }}>
      {cur && !adjusting && (
        <div className="imgdrop-main">
          {onView ? <button className="imgdrop-view" onClick={() => onView(sel)} aria-label="View full size"><img src={cur.src} alt={alt} /></button> : <img src={cur.src} alt={alt} />}
          {many && <span className={`imgdrop-tag${sel === 0 ? ' on' : ''}`}>{sel === 0 ? <><Eye size={12} />{hidden ? 'Main picture' : 'On the card'}</> : `${sel + 1} of ${images.length}`}</span>}
          {!busy && <span className="imgdrop-acts">
            {onView && <button className="btn sec sm" onClick={() => onView(sel)}><Maximize2 size={14} />View</button>}
            {!readOnly && sel === 0 && <button className="btn sec sm" onClick={() => setAdjusting(true)}><Crop size={14} />Adjust</button>}
            {!readOnly && <button className="btn sec sm" onClick={() => pick(sel)}><RefreshCw size={14} />Replace</button>}
          </span>}
        </div>
      )}
      {cur && adjusting && <FrameEditor src={cur.src} frame={cur.frame} shape={shape} aspect={aspect}
        onChange={(frame) => onChange(images.map((x, i) => (i === sel ? { src: x.src, ...(frame && { frame }) } : x)))} onDone={() => setAdjusting(false)} />}

      {cur && !adjusting && (many || !readOnly) && (
        <div className="imgdrop-strip" role="listbox" aria-label="Pictures">
          {images.map((x, i) => (
            <button key={`${i}-${x.src}`} role="option" aria-selected={i === sel} className={`imgdrop-th${i === sel ? ' sel' : ''}`} onClick={() => setPicked(i)} title={i === 0 ? 'Shown on the card' : `Picture ${i + 1}`}>
              <img src={x.src} alt="" loading="lazy" />{i === 0 && many && <span className="imgdrop-th-on" aria-hidden="true"><Eye size={10} /></span>}
            </button>
          ))}
          {!readOnly && <button className="imgdrop-th add" onClick={() => pick(null)} aria-label="Add pictures" title="Add pictures"><Plus size={16} /></button>}
        </div>
      )}
      {cur && !adjusting && !readOnly && (
        <div className="imgdrop-row">
          {sel > 0 && <button className="btn sec sm" onClick={() => move(sel)}><Eye size={14} />Show on the card</button>}
          <button className="btn sm" onClick={() => remove(sel)}><Trash2 size={14} />Remove</button>
          {onHidden && <label className="imgdrop-hide"><span>Show on the board</span>
            <input type="checkbox" role="switch" className="switch" checked={!hidden} onChange={(e) => onHidden(!e.target.checked)} /></label>}
        </div>
      )}
      {cur && hidden && !adjusting && <p className="imgdrop-note"><EyeOff size={13} />Hidden on the board. People see {many ? 'these pictures' : 'it'} when they open the card.</p>}

      {busy ? <span className="imgdrop-busy" role="status"><Spinner size={16} />Uploading{progress.of > 1 ? ` ${progress.n} of ${progress.of}` : ''}… {Math.round(progress.f * 100)}%</span>
        : !cur && !readOnly && (
          <button className="imgdrop-empty" onClick={() => pick(null)}><ImagePlus size={22} /><b>Upload images</b><span>or drop or paste them here · JPEG, PNG, WebP or GIF</span></button>)}
      {error && <p className="imgdrop-err" role="alert">{error}</p>}
      <input ref={input} type="file" accept={SAFE_IMAGE_TYPES.join(',')} multiple hidden onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = ''; }} />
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
