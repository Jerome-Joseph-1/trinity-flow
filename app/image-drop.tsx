'use client';
import { useRef, useState } from 'react';
import { ImagePlus, Maximize2, RefreshCw } from 'lucide-react';
import { SAFE_IMAGE_TYPES } from '@/lib/quota';
import { Spinner } from './ui';

/** The picture on an image card: drop, paste or pick a file to add one, or replace the one that's there. */
export function ImageDrop({ src, alt, readOnly, upload, onView }: {
  src?: string; alt: string; readOnly?: boolean; onView?: () => void;
  upload: (file: File, onProgress: (fraction: number) => void) => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');

  async function take(file?: File) {
    if (!file || readOnly) return;
    if (!SAFE_IMAGE_TYPES.includes(file.type)) { setError('Use a JPEG, PNG, WebP or GIF image.'); return; }
    setError(''); setProgress(0);
    try { await upload(file, setProgress); } catch (e) { setError((e as Error).message); } finally { setProgress(null); }
  }

  const busy = progress !== null;
  return (
    <div className={`imgdrop${src ? ' has' : ''}${over ? ' over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}
      onPaste={(e) => { const f = [...e.clipboardData.files][0]; if (f) { e.preventDefault(); void take(f); } }}>
      {src && (onView ? <button className="imgdrop-view" onClick={onView} aria-label="View full size"><img src={src} alt={alt} /></button> : <img src={src} alt={alt} />)}
      {busy ? <span className="imgdrop-busy" role="status"><Spinner size={16} />Uploading… {Math.round(progress * 100)}%</span>
        : src ? <span className="imgdrop-acts">
            {onView && <button className="btn sec sm" onClick={onView}><Maximize2 size={14} />View</button>}
            {!readOnly && <button className="btn sec sm" onClick={() => input.current?.click()}><RefreshCw size={14} />Replace</button>}
          </span>
        : !readOnly && (
          <button className="imgdrop-empty" onClick={() => input.current?.click()}><ImagePlus size={22} /><b>Upload an image</b><span>or drop or paste one here · JPEG, PNG, WebP or GIF</span></button>)}
      {error && <p className="imgdrop-err" role="alert">{error}</p>}
      <input ref={input} type="file" accept={SAFE_IMAGE_TYPES.join(',')} hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}
