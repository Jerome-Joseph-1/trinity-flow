import { Check, X } from 'lucide-react';
import type { Marker } from '@/lib/types';

/** The bullet for item i of a points list. */
export function MarkerGlyph({ marker = 'dot', i, size = 14 }: { marker?: Marker; i: number; size?: number }) {
  return (
    <span className={`mk mk-${marker}`} aria-hidden="true">
      {marker === 'dot' ? '•' : marker === 'number' ? `${i + 1}.` : marker === 'tick' ? <Check size={size} strokeWidth={2.5} /> : marker === 'cross' ? <X size={size} strokeWidth={2.5} /> : null}
    </span>
  );
}
