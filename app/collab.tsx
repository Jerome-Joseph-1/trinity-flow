'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Dialog } from 'radix-ui';
import { ViewportPortal, useReactFlow } from '@xyflow/react';
import { Check, Copy, RefreshCw, Trash2, UserPlus, X } from 'lucide-react';
import type { BoardSession, Peer } from '@/lib/board-session';
import { colorFor } from '@/live/protocol';
import { useBoard } from '@/lib/store';
import { Spinner, Tip } from './ui';

export type Role = 'editor' | 'viewer';
type Member = { email: string; role: Role; joined: boolean };
type Members = { owner: string; members: Member[]; code: string | null; mailed?: string[] };
export const MAX_MEMBERS = 3;

async function call<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? res.statusText);
  return json;
}

const initials = (name: string) => name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

/** Re-renders when the session's save state, live state or presence changes. */
export function useSession<T>(session: BoardSession | null, read: (s: BoardSession) => T, fallback: T, kind: 'state' | 'presence' = 'state'): T {
  const [, bump] = useState(0);
  useEffect(() => session?.on(() => bump((n) => n + 1), kind), [session, kind]);
  return session ? read(session) : fallback;
}

/** The faces of everyone else on the board right now (one per person, however many tabs they have open). */
export function PeerAvatars({ session }: { session: BoardSession | null }) {
  const peers = useSession(session, (s) => s.peers(), [] as Peer[], 'presence');
  const people = [...new Map(peers.map((p) => [p.user.email, p])).values()];
  if (!people.length) return null;
  return (
    <div className="peers" aria-label={`${people.length} other ${people.length > 1 ? 'people' : 'person'} on this board`}>
      {people.map((p) => (
        <Tip key={p.user.email} label={`${p.user.name}${p.user.role === 'viewer' ? ' (viewing)' : ''}`}>
          <span className="peer" style={{ background: p.user.color }} aria-label={p.user.name}>{initials(p.user.name)}</span>
        </Tip>
      ))}
    </div>
  );
}

/** Other people's cursors and the cards they have selected, drawn in board coordinates so they pan and zoom with it. */
export function PeerLayer({ session }: { session: BoardSession | null }) {
  const peers = useSession(session, (s) => s.peers(), [] as Peer[], 'presence');
  const nodes = useBoard((s) => s.nodes); // the same positions the cards are drawn at, so outlines move with them
  if (!peers.length) return null;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return (
    <ViewportPortal>
      {peers.flatMap((p) => (p.selection ?? []).slice(0, 50).map((id) => {
        const n = byId.get(id);
        if (!n) return null;
        const { x, y } = n.position, w = n.measured?.width ?? n.width ?? 0, h = n.measured?.height ?? n.height ?? 0;
        return <div key={`${p.client}-${id}`} className="peer-sel" style={{ transform: `translate(${x - 4}px, ${y - 4}px)`, width: w + 8, height: h + 8, borderColor: p.user.color }} />;
      }))}
      {peers.filter((p) => p.cursor).map((p) => (
        <div key={p.client} className="peer-cursor" style={{ transform: `translate(${p.cursor!.x}px, ${p.cursor!.y}px)`, color: p.user.color }}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 1.5l13 6.2-5.6 1.6L7 15z" fill="currentColor" stroke="#fff" strokeWidth="1.3" strokeLinejoin="round" /></svg>
          <span style={{ background: p.user.color }}>{p.user.name}</span>
        </div>
      ))}
    </ViewportPortal>
  );
}

/** Sends this person's cursor and selection to the others while anyone else is there. */
export function usePresence(session: BoardSession | null, board: React.RefObject<HTMLElement | null>) {
  const rf = useReactFlow();
  const selection = useBoard((s) => s.nodes.filter((n) => n.selected).map((n) => n.id).join(','));
  useEffect(() => { session?.setPresence({ selection: selection ? selection.split(',') : [] }); }, [session, selection]);
  useEffect(() => {
    const el = board.current;
    if (!session || !el) return;
    const move = (e: PointerEvent) => { if (session.live === 'on') session.setPresence({ cursor: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) }); };
    const leave = () => session.setPresence({ cursor: null });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }, [session, board, rf]);
}

const subscribeNoop = () => () => {};
const useOrigin = () => useSyncExternalStore(subscribeNoop, () => location.origin, () => '');

/**
 * Invite: the owner lists up to three people by email, each able to edit or only view. The link opens the
 * board only for those addresses, after they sign in with Google.
 */
export function InviteDialog({ projectId, open, onOpenChange, onChanged }: {
  projectId: string; open: boolean; onOpenChange: (o: boolean) => void; onChanged?: (count: number) => void;
}) {
  const [data, setData] = useState<Members | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('editor');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const origin = useOrigin();

  useEffect(() => {
    if (!open) return;
    setError('');
    call<Members>(`/api/projects/${projectId}/members`).then(setData, (e) => setError(e.message));
  }, [open, projectId]);

  const run = async (f: () => Promise<Members>) => {
    setBusy(true); setError('');
    try { const d = await f(); setData(d); onChanged?.(d.members.length); return d; }
    catch (e) { setError((e as Error).message); return null; }
    finally { setBusy(false); }
  };
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    // Several addresses can be pasted at once, separated by commas, spaces or new lines.
    const people = email.split(/[\s,;]+/).filter(Boolean).map((x) => ({ email: x, role }));
    if (!people.length) return;
    if (await run(() => call(`/api/projects/${projectId}/members`, 'POST', { people }))) setEmail('');
  };
  const link = data?.code ? `${origin}/app/invite/${data.code}` : '';
  const full = (data?.members.length ?? 0) >= MAX_MEMBERS;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="modal invite" aria-describedby="invite-d">
          <div className="invite-h"><Dialog.Title className="modal-t">Invite people</Dialog.Title>
            <Dialog.Close asChild><button className="ib" aria-label="Close"><X size={18} /></button></Dialog.Close></div>
          <p id="invite-d" className="modal-p">Up to {MAX_MEMBERS} people can work on this board with you. They sign in with Google using the address you enter here.</p>
          <form className="invite-add" onSubmit={add}>
            <input className="input" type="text" inputMode="email" autoComplete="off" spellCheck={false} placeholder={full ? `This board has ${MAX_MEMBERS} people` : 'name@example.com'}
              aria-label="Email address" value={email} onChange={(e) => setEmail(e.target.value)} disabled={full || busy} />
            <select className="input role" aria-label="Access for this person" value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={full || busy}>
              <option value="editor">Can edit</option><option value="viewer">Can view</option>
            </select>
            <button className="btn pri" disabled={full || busy || !email.trim()}>{busy ? <Spinner /> : <UserPlus size={16} />}Invite</button>
          </form>
          {error && <p className="form-err" role="alert">{error}</p>}
          {!data ? <div className="muted">{!error && <Spinner />}</div> : <>
            <ul className="members" aria-label="People on this board">
              <li><span className="peer" style={{ background: colorFor(data.owner.toLowerCase()) }}>{initials(data.owner)}</span><span className="m-e ell">{data.owner}</span><span className="muted">Owner</span></li>
              {data.members.map((m) => (
                <li key={m.email}>
                  <span className="peer" style={{ background: colorFor(m.email) }}>{initials(m.email)}</span>
                  <span className="m-e"><span className="ell">{m.email}</span>{!m.joined && <span className="muted"> · invited</span>}</span>
                  <select className="input xs role" aria-label={`Access for ${m.email}`} value={m.role} disabled={busy}
                    onChange={(e) => run(() => call(`/api/projects/${projectId}/members`, 'PATCH', { email: m.email, role: e.target.value }))}>
                    <option value="editor">Can edit</option><option value="viewer">Can view</option>
                  </select>
                  <Tip label="Remove"><button className="ib sm" aria-label={`Remove ${m.email}`} disabled={busy}
                    onClick={() => run(() => call(`/api/projects/${projectId}/members`, 'DELETE', { email: m.email }))}><Trash2 size={15} /></button></Tip>
                </li>
              ))}
            </ul>
            {link && <div className="invite-link">
              <span className="sec2-h">Invite link</span>
              <div className="share-link"><input className="input" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Invite link" />
                <button className="btn sec" onClick={() => navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => window.prompt('Copy this link', link))}>
                  {copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Copied' : 'Copy'}</button></div>
              <p className="muted">Send it any way you like. It opens the board only for the people listed above{data.mailed?.length ? '' : '; emails aren’t sent yet, so share it yourself'}.</p>
              <button className="btn sm" disabled={busy} onClick={() => run(() => call(`/api/projects/${projectId}/members/link`, 'POST'))}><RefreshCw size={14} />New link</button>
            </div>}
          </>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
