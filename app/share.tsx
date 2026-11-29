'use client';
import { useState } from 'react';
import { Popover } from 'radix-ui';
import { Check, Copy, Globe, Lock, Share2 } from 'lucide-react';
import type { Project } from '@/lib/types';

/** Private or public. Going public issues a new link; going private deletes it. */
export function ShareButton({ project, signedIn, open, setOpen, onChange }: {
  project: Project; signedIn: boolean; open: boolean; setOpen: (o: boolean) => void; onChange: (code?: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = project.shared && `${location.origin}/s/${project.shared}`;
  const set = async (pub: boolean) => {
    setBusy(true);
    const res = await fetch(`/api/projects/${project.id}/share`, { method: pub ? 'POST' : 'DELETE' });
    setBusy(false);
    if (res.ok) onChange(pub ? (await res.json()).code : undefined);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild><button className={`btn sm${project.shared ? ' on' : ''}`}>{project.shared ? <Globe size={16} /> : <Share2 size={16} />}Share</button></Popover.Trigger>
      <Popover.Portal><Popover.Content className="menu share" align="end" sideOffset={6}>
        <div className="share-h">Share this board</div>
        {!signedIn ? <p className="muted">Projects stored only in this browser can’t be shared. Sign in to share boards with a link.</p> : <>
          <div className="seg2" role="radiogroup" aria-label="Visibility">
            <button role="radio" aria-checked={!project.shared} className={!project.shared ? 'on' : ''} disabled={busy} onClick={() => project.shared && set(false)}><Lock size={14} />Private</button>
            <button role="radio" aria-checked={!!project.shared} className={project.shared ? 'on' : ''} disabled={busy} onClick={() => !project.shared && set(true)}><Globe size={14} />Public link</button>
          </div>
          {url ? <>
            <div className="share-link"><input className="input" readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Share link" />
              <button className="btn sec" onClick={() => navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => window.prompt('Copy this link', url))}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Copied' : 'Copy'}</button></div>
            <p className="muted">Anyone with the link can view, but not edit. They can copy it to their own desk. Making it private deletes this link; sharing again creates a new one.</p>
            <button className="btn sm danger-text" disabled={busy} onClick={() => set(false)}>Delete link</button>
          </> : <p className="muted">Only you can see this board.</p>}
        </>}
      </Popover.Content></Popover.Portal>
    </Popover.Root>
  );
}
