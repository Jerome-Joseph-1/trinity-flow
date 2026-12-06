'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DropdownMenu, Tooltip } from 'radix-ui';
import { useHotkeys } from 'react-hotkeys-hook';
import { Globe, MoreHorizontal, Plus, Trash2, Users } from 'lucide-react';
import { makeProject, TEMPLATES } from '@/lib/templates';
import { EXAMPLE_META, exampleMeta } from '@/lib/examples-meta';
import { useData, type User } from '@/lib/use-data';
import type { ProjectSummary } from '@/lib/preview';
import { Sidebar } from './sidebar';
import { NewProject, Onboarding, Palette, QuotaDialog } from './dialogs';
import { blockIfFull, refreshUsage } from '@/lib/quota';
import { PlanBadge, Spinner, StorageBanner, Thumb } from './ui';

const ago = (t?: number) => {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};


// Small drawings for the "Start a board" tiles, one per template.
const TPL_ART: Record<string, [string, React.ReactNode]> = {
  blank: ['var(--surface-2)', <svg key="b" width="64" height="44" viewBox="0 0 64 44" aria-hidden="true"><rect x="2" y="2" width="60" height="40" rx="8" fill="none" stroke="#C9C5BC" strokeWidth="1.5" strokeDasharray="4 4" /><path d="M32 15v14M25 22h14" stroke="#8C897F" strokeWidth="2" strokeLinecap="round" /></svg>],
  investigation: ['var(--tint-amber)', <svg key="i" width="120" height="70" viewBox="0 0 120 70" aria-hidden="true"><g stroke="#E2B55C" strokeWidth="1.5"><path d="M60 35 L22 14M60 35 L22 56M60 35 L98 14M60 35 L98 56" /></g><rect x="44" y="26" width="32" height="18" rx="4" fill="#fff" stroke="#D9A24A" strokeWidth="1.5" /><g fill="#fff" stroke="#E3D3B4" strokeWidth="1.5"><rect x="6" y="6" width="28" height="15" rx="4" /><rect x="6" y="49" width="28" height="15" rx="4" /><rect x="86" y="6" width="28" height="15" rx="4" /><rect x="86" y="49" width="28" height="15" rx="4" /></g></svg>],
  timeline: ['var(--tint-green)', <svg key="t" width="130" height="40" viewBox="0 0 130 40" aria-hidden="true"><path d="M8 20h114" stroke="#8ED3C7" strokeWidth="1.5" /><g fill="#fff" stroke="#5CC0B1" strokeWidth="1.5"><rect x="4" y="10" width="28" height="20" rx="4" /><rect x="38" y="10" width="28" height="20" rx="4" /><rect x="72" y="10" width="28" height="20" rx="4" /><rect x="106" y="10" width="20" height="20" rx="4" /></g></svg>],
  'claim-check': ['var(--tint-red)', <svg key="c" width="120" height="70" viewBox="0 0 120 70" aria-hidden="true"><g stroke="#EDA196" strokeWidth="1.5"><path d="M60 26 L24 50M60 26 L60 50M60 26 L96 50" /></g><rect x="40" y="6" width="40" height="20" rx="4" fill="#fff" stroke="#E07A6C" strokeWidth="1.5" /><g fill="#fff" stroke="#F0C3BC" strokeWidth="1.5"><rect x="8" y="48" width="32" height="16" rx="4" /><rect x="44" y="48" width="32" height="16" rx="4" /><rect x="80" y="48" width="32" height="16" rx="4" /></g></svg>],
};

export function Home({ user }: { user: User }) {
  const router = useRouter();
  const { repo, desk, saveDesk, projects, examples, total, next, loadMore, loadingMore, drop, error } = useData(user);
  const [dialog, setDialog] = useState<null | 'desk' | 'new' | 'palette'>(null);
  const [busy, setBusy] = useState<string | null>(null); // template being created or project being deleted
  useHotkeys('mod+k', () => setDialog('palette'), { preventDefault: true });
  useHotkeys('n', () => setDialog('new'));

  useEffect(() => { if (user) void refreshUsage(); }, [user]);
  // Boards other people invited this account to.
  type SharedBoard = ProjectSummary & { owner: string; role: 'editor' | 'viewer' };
  const [sharedBoards, setShared] = useState<SharedBoard[]>([]);
  useEffect(() => {
    if (!user || user.local) return;
    fetch('/api/projects/shared').then((r) => (r.ok ? r.json() : { items: [] })).then((d) => setShared(d.items ?? []), () => {});
  }, [user]);

  // /app?example=dyatlov (from the landing page) opens that example once the examples are loaded.
  // If this desk no longer has it (it was deleted), a fresh copy is made. Anything else falls back to this page,
  // so the "Opening example" screen can never hang.
  const [opening, setOpening] = useState<string | null>(null);
  useEffect(() => { setOpening(new URLSearchParams(window.location.search).get('example')); }, []);
  useEffect(() => {
    if (!opening || (!examples && !error)) return;
    const name = EXAMPLE_META.find((e) => e.slug === opening)?.name;
    const found = name && examples?.find((x) => x.name === name);
    const giveUp = () => { setOpening(null); router.replace('/app'); };
    if (found) { router.replace(`/app/p/${found.id}`); return; }
    if (!name || error) { giveUp(); return; }
    const copy = makeProject(name, name, true);
    repo.save(copy).then(() => router.replace(`/app/p/${copy.id}`)).catch(giveUp);
  }, [opening, examples, error]); // eslint-disable-line react-hooks/exhaustive-deps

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
  // Every example is always offered. One this desk no longer has (it was deleted) gets a fresh copy when opened.
  const exampleCard = (m: (typeof EXAMPLE_META)[number]) => {
    const p = examples?.find((x) => x.name === m.name);
    const inner = <>
      <span className="pthumb"><img src={`/landing/ex-${m.slug}.webp`} alt="" loading="lazy" /><span className="chip ptag ex-tag"><i style={{ background: m.dot }} />{m.tag}</span></span>
      <span className="pbody"><span className="pname ell">{m.name}</span><span className="pdesc">{m.text}</span></span>
    </>;
    return p
      ? <Link key={m.slug} href={`/app/p/${p.id}`} className="pcard ex">{inner}</Link>
      : <button key={m.slug} className="pcard ex" onClick={() => setOpening(m.slug)}>{inner}</button>;
  };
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

  if (opening) return <div className="page"><div className="loading-board" role="status"><Spinner size={22} />Opening example…</div></div>;

  return (
    <Tooltip.Provider delayDuration={300}>
      <div className="shell">
        <Sidebar user={user} desk={desk} recent={projects} active="projects" onDesk={() => setDialog('desk')} onSearch={() => setDialog('palette')} />
        <div className="shell-main">
        {user && <StorageBanner />}
        <main className="home-in">
          <div className="hello">
            <h1>Projects</h1>
            <span className="push" />
            {user && <PlanBadge />}
            <button className="btn pri lg" onClick={() => setDialog('new')}><Plus size={16} />New project<kbd className="kbd on-pri">N</kbd></button>
          </div>
          {error && <div className="banner error">Couldn’t load projects: {error}</div>}

          <section aria-labelledby="start-h">
            <h2 className="sec-t" id="start-h">Start a board</h2>
            <div className="htpls">
              {TEMPLATES.map((t) => (
                <button key={t.id} className="htpl" disabled={!!busy} aria-busy={busy === t.id} onClick={() => create(t.id, t.id === 'blank' ? 'Untitled project' : t.name)}>
                  <span className="pv" style={{ background: TPL_ART[t.id]?.[0] }}>{busy === t.id ? <Spinner size={20} /> : TPL_ART[t.id]?.[1]}</span>
                  <span className="tx"><b>{t.name}</b><span>{t.description}</span></span>
                </button>
              ))}
            </div>
          </section>

          {!projects && !error && <div className="pgrid" aria-busy="true" aria-label="Loading projects">{[0, 1, 2, 3].map((i) => <div key={i} className="pcard skel"><span className="pthumb" /><span className="pbody"><span className="sk sk-t" /><span className="sk sk-m" /></span></div>)}</div>}
          {projects && (
            <>
              <section aria-labelledby="mine-h"><h2 className="sec-t" id="mine-h">Recent <span>{total || ''}</span></h2>
                {mine.length ? <div className="pgrid">{mine.map(card)}</div> : <p className="muted">No projects yet. Pick a starting point above.</p>}
                {next && <button className="btn sec load-more" onClick={loadMore} disabled={loadingMore} aria-busy={loadingMore}>{loadingMore && <Spinner />}Load more</button>}
              </section>
              {sharedBoards.length > 0 && <section aria-labelledby="shared-h"><h2 className="sec-t" id="shared-h">Shared with you</h2>
                <div className="pgrid">{sharedBoards.map((p) => (
                  <Link key={p.id} href={`/app/p/${p.id}`} className="pcard pcard-link">
                    <span className="pthumb"><span className="chip ptag"><Users size={12} />{p.role === 'editor' ? 'Can edit' : 'Can view'}</span><Thumb preview={p.preview} /></span>
                    <span className="pbody"><span className="pname ell">{p.name}</span><span className="pmeta ell">{p.owner} · edited {ago(p.updatedAt)}</span></span>
                  </Link>))}</div></section>}
              <section aria-labelledby="ex-h" id="examples"><h2 className="sec-t" id="ex-h">Examples</h2>
                <div className="pgrid">{EXAMPLE_META.map(exampleCard)}{examples?.filter((x) => !exampleMeta(x.name)).map(card)}</div></section>
            </>
          )}
        </main>
        </div>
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
