'use client';
import type { Preview } from '@/lib/preview';
import { useFormStatus } from 'react-dom';
import { DropdownMenu, Tooltip } from 'radix-ui';
import { Anchor, Camera, Feather, Globe, HardDrive, Landmark, Loader2, LogOut, Newspaper, Scale, Search, Settings2, Sparkles } from 'lucide-react';
import type { Desk } from '@/lib/types';
import { signInWithGoogle, signOutUser } from './actions';
import { mb, refreshUsage, useQuota } from '@/lib/quota';

export function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal><Tooltip.Content className="tip" sideOffset={6}>{label}</Tooltip.Content></Tooltip.Portal>
    </Tooltip.Root>
  );
}

export const SYMBOLS = { newspaper: Newspaper, search: Search, feather: Feather, landmark: Landmark, scale: Scale, anchor: Anchor, globe: Globe, camera: Camera };

export function DeskSymbol({ desk, size = 22 }: { desk: Desk; size?: number }) {
  const Icon = SYMBOLS[desk.symbol as keyof typeof SYMBOLS];
  return (
    <span className={`logo${desk.symbol in SYMBOLS && !desk.logo ? ' sym-logo' : ''}`} style={{ width: size, height: size, fontSize: size * 0.55 }}>
      {desk.logo ? <img src={desk.logo} alt="" /> : Icon ? <Icon size={size * 0.62} /> : (desk.name.trim()[0] ?? 'A').toUpperCase()}
    </span>
  );
}

/** Signed in: avatar menu. Signed out: a quiet "this browser only" marker and a sign-in button. */
export function Account({ user, onDesk, compact }: { user: { name: string; image?: string | null; local?: boolean } | null; onDesk: () => void; compact?: boolean }) {
  if (!user) return (
    <>
      {!compact && <Tip label="Signed out: projects are stored in this browser only"><span className="local-pill"><HardDrive size={14} />This browser only</span></Tip>}
      <form action={signInWithGoogle}><SubmitButton>Sign in</SubmitButton></form>
    </>
  );
  return (
    <DropdownMenu.Root onOpenChange={(o) => o && refreshUsage()}>
      <DropdownMenu.Trigger asChild><button className="av-btn" aria-label="Account">{user.image ? <img src={user.image} alt="" /> : user.name[0]}</button></DropdownMenu.Trigger>
      <DropdownMenu.Portal><DropdownMenu.Content className="menu" align="end" sideOffset={6}>
        <DropdownMenu.Label className="m-label">{user.name}</DropdownMenu.Label>
        <StorageBar inMenu />
        <DropdownMenu.Separator className="m-sep" />
        <DropdownMenu.Item className="mi" asChild><a href="/app/settings"><Settings2 size={16} />Settings and storage</a></DropdownMenu.Item>
        <DropdownMenu.Item className="mi" onSelect={onDesk}><Settings2 size={16} />Desk name and symbol</DropdownMenu.Item>
        {!user.local && <DropdownMenu.Item className="mi" onSelect={() => signOutUser()}><LogOut size={16} />Sign out</DropdownMenu.Item>}
      </DropdownMenu.Content></DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** A miniature of the board from its stored preview: cards with their titles, colours and claim status, and the lines between them. */
export function Thumb({ preview }: { preview: Preview | null }) {
  if (!preview?.n.length) return null;
  const all = preview.n.map(([x, y, w, h, circle, title, color, status]) => ({ x, y, w, h, circle, title, color, status }));
  const minX = Math.min(...all.map((r) => r.x)), minY = Math.min(...all.map((r) => r.y));
  const w = Math.max(...all.map((r) => r.x + r.w)) - minX, h = Math.max(...all.map((r) => r.y + r.h)) - minY;
  // Large boards show a readable window around their middle rather than the whole board at a tiny scale.
  const vw = Math.min(w + 80, 820), vh = Math.min(h + 80, vw * 0.62);
  const cx = all.reduce((t, r) => t + r.x + r.w / 2, 0) / all.length, cy = all.reduce((t, r) => t + r.y + r.h / 2, 0) / all.length;
  const vx = Math.min(Math.max(cx - vw / 2, minX - 40), minX + w + 40 - vw), vy = Math.min(Math.max(cy - vh / 2, minY - 40), minY + h + 40 - vh);
  const mid = (r: (typeof all)[number]) => [r.x + r.w / 2, r.y + r.h / 2];
  return (
    <svg className="thumb" viewBox={`${vx} ${vy} ${vw} ${vh}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {preview.e.map(([s, t], i) => {
        const a = all[s], b = all[t];
        if (!a || !b) return null;
        const [x1, y1] = mid(a), [x2, y2] = mid(b);
        return <path key={i} className="th-e" d={`M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`} />;
      })}
      {all.map((r, i) => r.circle
        ? <g key={i}><circle className={`th-c t-${r.color || 'none'}`} cx={r.x + 32} cy={r.y + 32} r={32} />
            {r.title && <text className="th-i" x={r.x + 32} y={r.y + 38} textAnchor="middle">{r.title.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()}</text>}</g>
        : <g key={i}><rect className={`th-c t-${r.color || 'none'}`} x={r.x} y={r.y} width={r.w} height={r.h} rx={10} />
            {r.title
              ? <text className="th-t" x={r.x + 14} y={r.y + 28}>{r.title}</text>
              : <rect className="th-bar" x={r.x + 14} y={r.y + 16} width={r.w * 0.58} height={10} rx={5} />}
            {r.status && <rect className={`th-s s-${r.status}`} x={r.x + 14} y={r.y + r.h - 30} width={74} height={16} rx={5} />}</g>)}
    </svg>
  );
}

export function StorageBar({ inMenu }: { inMenu?: boolean }) {
  const { used, limit, unlimited } = useQuota();
  if (used === null || (unlimited && inMenu)) return null;
  if (unlimited) return <div className="storage-t"><span>Storage</span><span>{mb(used)} used</span></div>;
  const pct = Math.min(100, (used / limit) * 100);
  return (
    <div className="storage" role="group" aria-label="Storage">
      <div className="storage-t"><span>Storage</span><span>{mb(used)} of {mb(limit)}</span></div>
      <div className="bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><i className={pct >= 100 ? 'full' : pct >= 90 ? 'warn' : ''} style={{ width: `${Math.max(pct, 1)}%` }} /></div>
    </div>
  );
}

export const Spinner = ({ size = 14 }: { size?: number }) => <Loader2 size={size} className="spin" aria-hidden="true" />;

/** A form submit button that shows a spinner and disables itself while the action runs. */
export function SubmitButton({ className = 'btn sec sm', children }: { className?: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending} aria-busy={pending}>{pending && <Spinner />}{children}</button>;
}

/** Free: "Go Pro" to pricing. Pro: a quiet tag that opens billing. */
export function PlanBadge() {
  const { plan, used, billing } = useQuota();
  if (used === null || (!billing && plan !== 'pro')) return null; // no payments set up (e.g. self-hosted): nothing to sell
  return plan === 'pro'
    ? <a className="pro-tag" href="/api/billing/portal" title="Manage billing">Pro</a>
    : <a className="go-pro" href="/pricing"><Sparkles size={13} />Go Pro</a>;
}

/** Persistent strip above the top bar while storage is full, nearly full, or a payment has failed. */
export function StorageBanner() {
  const { used, limit, graceEnds, billing } = useQuota();
  if (used === null) return null;
  const actions = <><a className="btn sm" href="/app/settings#storage">Free up space</a>{billing && <a className="btn sm sec" href="/pricing">Upgrade</a>}</>;
  if (graceEnds) return (
    <div className="sbanner red" role="alert"><span><b>Payment failed.</b> Pro stays on until {new Date(graceEnds).toLocaleDateString()}. Update your card to keep it.</span>
      <a className="btn sm sec" href="/api/billing/portal">Update payment</a></div>
  );
  if (used >= limit) return <div className="sbanner red" role="alert"><span><b>Storage full</b> · {mb(used)} of {mb(limit)}. View, rearrange, export and delete still work; new images and growing text are paused.</span>{actions}</div>;
  if (used >= limit * 0.9) return <div className="sbanner amber" role="status"><span><b>Storage almost full</b> · {mb(used)} of {mb(limit)}.</span>{actions}</div>;
  return null;
}
