'use client';
import { useState } from 'react';
import { Dialog } from 'radix-ui';
import { Command } from 'cmdk';
import imageCompression from 'browser-image-compression';
import { Cloud, HardDrive, Upload } from 'lucide-react';
import { TEMPLATES } from '@/lib/templates';
import type { Desk } from '@/lib/types';
import { signInWithGoogle } from './actions';
import { DeskSymbol, Spinner, StorageBar, SubmitButton, SYMBOLS } from './ui';
import { isSafeImage, SAFE_IMAGE_TYPES, useQuota } from '@/lib/quota';

function Modal({ open, onOpenChange, title, children, wide }: { open: boolean; onOpenChange?: (o: boolean) => void; title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className={`modal${wide ? ' wide' : ''}`} aria-describedby={undefined}>
          <Dialog.Title className="modal-t">{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** First run: name the desk and pick a symbol, then (if signed out) explain where data lives. */
export function Onboarding({ open, initial, signedIn, editOnly, onDone }: {
  open: boolean; initial: Desk; signedIn: boolean; editOnly?: boolean; onDone: (d: Desk) => void | Promise<void>;
}) {
  const [desk, setDesk] = useState(initial);
  const [step, setStep] = useState<'desk' | 'storage'>('desk');
  const next = () => (signedIn || editOnly ? onDone(desk) : setStep('storage'));
  const logo = async (file?: File) => file && isSafeImage(file) && setDesk({ ...desk, logo: await imageCompression.getDataUrlFromFile(await imageCompression(file, { maxWidthOrHeight: 128 })) });

  return (
    <Modal open={open} onOpenChange={editOnly ? (o) => !o && onDone(desk) : undefined} title={step === 'desk' ? (editOnly ? 'Your desk' : 'Welcome to Askedin Flow') : 'Where your work is kept'}>
      {step === 'desk' ? (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); next(); }}>
          <label className="stack-sm"><span className="lbl">Desk name</span>
            <span className="field"><DeskSymbol desk={desk} /><input ref={(el) => { if (el && !el.dataset.focused) { el.dataset.focused = '1'; el.focus(); } }} value={desk.name} onChange={(e) => setDesk({ ...desk, name: e.target.value })} placeholder="e.g. Ortega Desk" required /></span></label>
          <div className="stack-sm"><span className="lbl">Symbol</span>
            <div className="symbols">
              <button type="button" className={`sym${!desk.symbol && !desk.logo ? ' on' : ''}`} onClick={() => setDesk({ ...desk, symbol: '', logo: undefined })} aria-label="First letter">{(desk.name.trim()[0] ?? 'A').toUpperCase()}</button>
              {Object.entries(SYMBOLS).map(([k, Icon]) => (
                <button type="button" key={k} className={`sym${desk.symbol === k && !desk.logo ? ' on' : ''}`} onClick={() => setDesk({ ...desk, symbol: k, logo: undefined })} aria-label={k}><Icon size={18} /></button>
              ))}
              <label className={`sym${desk.logo ? ' on' : ''}`} aria-label="Upload a logo" title="Upload a logo">
                {desk.logo ? <img src={desk.logo} alt="" /> : <Upload size={18} />}
                <input type="file" accept={SAFE_IMAGE_TYPES.join(",")} hidden onChange={(e) => logo(e.target.files?.[0])} />
              </label>
            </div></div>
          <button className="btn pri lg" type="submit">{editOnly ? 'Save' : 'Continue'}</button>
        </form>
      ) : (
        <div className="stack">
          <div className="choice"><HardDrive size={20} /><div><b>You’re not signed in.</b><p>Projects and images stay in this browser only. Nothing is sent to a server, and clearing browser data deletes them.</p></div></div>
          <div className="choice"><Cloud size={20} /><div><b>Sign in to keep your work.</b><p>With a Google account your desk is saved privately and available on any device.</p></div></div>
          <div className="row-end">
            <button className="btn sec lg" onClick={() => onDone(desk)}>Continue in this browser</button>
            <form action={async () => { await onDone(desk); await signInWithGoogle(); }}><SubmitButton className="btn pri lg">Sign in with Google</SubmitButton></form>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function NewProject({ open, onOpenChange, onCreate, busy }: { open: boolean; onOpenChange: (o: boolean) => void; onCreate: (template: string, name: string) => void; busy?: string | null }) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="New project" wide>
      <div className="templates">
        {TEMPLATES.map((t) => (
          <button key={t.id} className="tpl" disabled={!!busy} aria-busy={busy === t.id} onClick={() => onCreate(t.id, t.id === 'blank' ? 'Untitled project' : t.name)}>
            <b>{busy === t.id && <Spinner />}{t.name}</b><span>{t.description}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

export type PaletteItem = { id: string; group: string; label: string; hint?: string; run: () => void };
export function Palette({ open, onOpenChange, items }: { open: boolean; onOpenChange: (o: boolean) => void; items: PaletteItem[] }) {
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <Command.Dialog open={open} onOpenChange={onOpenChange} label="Command menu" className="palette" overlayClassName="overlay">
      <Command.Input placeholder="Search cards, projects and actions…" />
      <Command.List>
        <Command.Empty>No results.</Command.Empty>
        {groups.map((g) => (
          <Command.Group key={g} heading={g}>
            {items.filter((i) => i.group === g).map((i) => (
              <Command.Item key={i.id} value={`${i.label} ${i.id}`} onSelect={() => { onOpenChange(false); i.run(); }}>
                {i.label}{i.hint && <kbd className="kbd">{i.hint}</kbd>}
              </Command.Item>
            ))}
          </Command.Group>
        ))}
      </Command.List>
    </Command.Dialog>
  );
}

export function QuotaDialog({ onManage }: { onManage?: () => void }) {
  const open = useQuota((q) => q.dialog);
  const close = () => useQuota.setState({ dialog: false });
  return (
    <Modal open={open} onOpenChange={(o) => !o && close()} title="Your storage is full">
      <p className="modal-p">Your account has used all of its storage. You can still view and edit what you have, but new cards, images and projects can’t be saved until you free some space.</p>
      <p className="modal-p">Delete images you no longer need, or projects you’ve finished with. Space from deleted images is released within a day.</p>
      <StorageBar />
      <div className="row-end">
        <button className="btn sec lg" onClick={close}>Close</button>
        {onManage && <button className="btn pri lg" onClick={() => { close(); onManage(); }}>Manage projects</button>}
      </div>
    </Modal>
  );
}
