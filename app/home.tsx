'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DropdownMenu, Tooltip } from 'radix-ui';
import { useHotkeys } from 'react-hotkeys-hook';
import { Globe, HardDrive, MoreHorizontal, Plus, Search, Trash2 } from 'lucide-react';
import { makeProject } from '@/lib/templates';
import { useData, type User } from '@/lib/use-data';
import type { ProjectSummary } from '@/lib/preview';
import { signInWithGoogle } from './actions';
import { NewProject, Onboarding, Palette, QuotaDialog } from './dialogs';
import { blockIfFull, mb, refreshUsage, useQuota } from '@/lib/quota';
import { Account, DeskSymbol, PlanBadge, Spinner, StorageBanner, SubmitButton, Thumb } from './ui';

const ago = (t?: number) => {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

export function Home({ user }: { user: User }) {
  const router = useRouter();
  const { repo, desk, saveDesk, projects, examples, total, next, loadMore, loadingMore, drop, error } = useData(user);
  const [dialog, setDialog] = useState<null | 'desk' | 'new' | 'palette'>(null);
  const [busy, setBusy] = useState<string | null>(null); // template being created or project being deleted
  useHotkeys('mod+k', () => setDialog('palette'), { preventDefault: true });
  useHotkeys('n', () => setDialog('new'));

  useEffect(() => { if (user) void refreshUsage(); }, [user]);

  async function create(template: string, name: string) {
    if (user && blockIfFull()) return;
    setBusy(template);
    try {
      const p = makeProject(template, name);
      await repo.save(p);
      router.push(`/app/p/${p.id}`);
    } catch (e) { setBusy(null); alert(`Couldn’t create the project: ${(e as Error).message}`); }
  }
  async function remove(p: ProjectSummary) {
    if (!confirm(`Delete “${p.name}”? This can’t be undone.`)) return;
    setBusy(p.id);
    try {
      await repo.remove(p.id);
      drop(p.id);
      if (user) void refreshUsage();
    } catch (e) { alert(`Couldn’t delete: ${(e as Error).message}`); }
    setBusy(null);
  }

  const mine = projects ?? [];
  const card = (p: ProjectSummary) => (
    <div key={p.id} className={`pcard${busy === p.id ? ' busy' : ''}`} aria-busy={busy === p.id}>
      {busy === p.id && <span className="pbusy"><Spinner size={20} /></span>}
      <Link href={`/app/p/${p.id}`} className="pcard-link">
        <span className="pthumb">{p.example && <span className="chip ptag">Example</span>}{p.shared && <span className="chip ptag pub"><Globe size={12} />Public</span>}<Thumb preview={p.preview} /></span>
        <span className="pbody"><span className="pname ell">{p.name}</span><span className="pmeta">{p.cards} card{p.cards === 1 ? '' : 's'} · edited {ago(p.updatedAt)}</span></span>
      </Link>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild><button className="ib sm pmore" aria-label={`Options for ${p.name}`}><MoreHorizontal size={16} /></button></DropdownMenu.Trigger>
        <DropdownMenu.Portal><DropdownMenu.Content className="menu" align="end">
          <DropdownMenu.Item className="mi danger" onSelect={() => remove(p)}><Trash2 size={16} />Delete project</DropdownMenu.Item>
        </DropdownMenu.Content></DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );

  return (
    <Tooltip.Provider delayDuration={300}>
      <div className="page">
        {user && <StorageBanner />}
        <header className="top2">
          <button className="home-btn" onClick={() => setDialog('desk')} title="Desk name and symbol">{desk && <><DeskSymbol desk={desk} size={24} />{desk.name}</>}</button>
          <div className="top-r">
            <button className="search-btn" onClick={() => setDialog('palette')}><Search size={16} />Search<kbd className="kbd">⌘K</kbd></button>
            {user && <PlanBadge />}
            {user && <Account user={user} onDesk={() => setDialog('desk')} />}
          </div>
        </header>
        <main className="home-in">
          <div className="home-h"><h1>Projects</h1><button className="btn pri push" onClick={() => setDialog('new')}><Plus size={16} />New project</button></div>
          {!user && (
            <div className="banner"><HardDrive size={18} /><span><b>Stored in this browser only.</b> Nothing is sent to a server. Sign in to keep projects in your account.</span>
              <form action={signInWithGoogle} className="push"><SubmitButton>Sign in with Google</SubmitButton></form></div>
          )}
          {error && <div className="banner error">Couldn’t load projects: {error}</div>}
          {!projects && !error && <div className="pgrid" aria-busy="true" aria-label="Loading projects">{[0, 1, 2, 3].map((i) => <div key={i} className="pcard skel"><span className="pthumb" /><span className="pbody"><span className="sk sk-t" /><span className="sk sk-m" /></span></div>)}</div>}
          {projects && (
            <>
              <section><h2 className="sec-t">Your projects <span>{total || ''}</span></h2>
                <div className="pgrid">
                  <button className="pcard pnew" onClick={() => setDialog('new')}><span className="plus"><Plus size={18} /></span>New project</button>
                  {mine.map(card)}
                </div>
                {next && <button className="btn sec load-more" onClick={loadMore} disabled={loadingMore} aria-busy={loadingMore}>{loadingMore && <Spinner />}Load more</button>}
              </section>
              {!!examples?.length && <section><h2 className="sec-t">Examples</h2><div className="pgrid">{examples.map(card)}</div></section>}
            </>
          )}
        </main>
        {(desk === null || dialog === 'desk') && (
          <Onboarding open initial={desk ?? { name: user ? `${user.name.split(' ')[0]}’s desk` : '', symbol: '' }} signedIn={!!user} editOnly={dialog === 'desk'}
            onDone={async (d) => { setDialog(null); await saveDesk(d); }} />
        )}
        <QuotaDialog />
        <NewProject open={dialog === 'new'} onOpenChange={(o) => setDialog(o ? 'new' : null)} onCreate={create} busy={busy} />
        <Palette open={dialog === 'palette'} onOpenChange={(o) => setDialog(o ? 'palette' : null)}
          items={[{ id: 'new', group: 'Create', label: 'New project', hint: 'N', run: () => setDialog('new') },
            ...[...mine, ...(examples ?? [])].map((p) => ({ id: p.id, group: 'Projects', label: p.name, run: () => router.push(`/app/p/${p.id}`) }))]} />
      </div>
    </Tooltip.Provider>
  );
}
