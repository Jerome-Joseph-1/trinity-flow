'use client';
import Link from 'next/link';
import { ChevronDown, Compass, FolderOpen, Search, Settings2 } from 'lucide-react';
import type { Desk } from '@/lib/types';
import type { ProjectSummary } from '@/lib/preview';
import type { User } from '@/lib/use-data';
import { signInWithGoogle } from './actions';
import { Account, DeskSymbol, StorageBar, SubmitButton } from './ui';
import { ThemeToggle } from './theme';

const DOTS = ['#F2A93B', '#22B3A1', '#E85D4A', '#2E5BD8'];

/** The left column on the projects and settings screens: desk, search, places, recent boards and the account. */
export function Sidebar({ user, desk, recent, active, onDesk, onSearch }: {
  user: User; desk?: Desk | null; recent?: ProjectSummary[] | null; active: 'projects' | 'settings';
  onDesk?: () => void; onSearch?: () => void;
}) {
  return (
    <aside className="side" aria-label="Navigation">
      {onDesk ? (
        <button className="desk-btn" onClick={onDesk} aria-label={desk ? `Desk: ${desk.name}. Change name or symbol` : 'Desk'}>
          {desk && <><DeskSymbol desk={desk} size={28} /><span className="ell">{desk.name}</span><ChevronDown size={15} className="chev" /></>}
        </button>
      ) : <Link href="/app" className="desk-btn">{desk && <><DeskSymbol desk={desk} size={28} /><span className="ell">{desk.name}</span></>}</Link>}
      {onSearch && <button className="search-btn side-search" onClick={onSearch}><Search size={16} />Search<kbd className="kbd">⌘K</kbd></button>}
      <nav className="side-nav">
        <Link href="/app" className={`nv${active === 'projects' ? ' on' : ''}`} aria-current={active === 'projects' ? 'page' : undefined}><FolderOpen size={18} />Projects</Link>
        <Link href="/app#examples" className="nv"><Compass size={18} />Examples</Link>
        <Link href="/app/settings" className={`nv${active === 'settings' ? ' on' : ''}`} aria-current={active === 'settings' ? 'page' : undefined}><Settings2 size={18} />Settings</Link>
      </nav>
      {!!recent?.length && <>
        <div className="side-l">Recent</div>
        {recent.slice(0, 5).map((p, i) => <Link key={p.id} href={`/app/p/${p.id}`} className="rec"><i style={{ background: DOTS[i % DOTS.length] }} /><span className="ell">{p.name}</span></Link>)}
      </>}
      <div className="side-b">
        {user ? <div className="side-store"><StorageBar /></div> : (
          <div className="side-store"><p>Boards are saved in this browser. Sign in to keep them on every device.</p>
            <form action={signInWithGoogle}><SubmitButton>Sign in with Google</SubmitButton></form></div>
        )}
        <div className="me">
          {user ? <><Account user={user} onDesk={onDesk ?? (() => {})} compact /><span className="me-t"><b className="ell">{user.name}</b></span></> : <span className="me-t"><b>Not signed in</b></span>}
          <ThemeToggle />
        </div>
      </div>
    </aside>
  );
}
