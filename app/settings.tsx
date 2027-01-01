'use client';
import { useEffect, useState } from 'react';
import { Tooltip } from 'radix-ui';
import { Download, Trash2, Upload } from 'lucide-react';
import { exportProjects, importFile } from '@/lib/export';
import { mb, refreshUsage, useQuota } from '@/lib/quota';
import { useData, type User } from '@/lib/use-data';
import { PLANS } from '@/lib/plans';
import { signOutUser } from './actions';
import { Spinner, StorageBanner, StorageBar } from './ui';
import { Sidebar } from './sidebar';
import { ThemeChoice } from './theme';

type Img = { key: string; size: number; created_at: string; projects: string[]; src: string };
type StorageInfo = { projects: { id: string; name: string; size: number }[]; images: Img[]; next: string | null };

/** What the billing routes report when they send someone back here (?billing=…). */
const BILLING: Record<string, { text: string; error?: boolean }> = {
  success: { text: 'Payment received. You’re on Pro.' },
  pending: { text: 'Your payment is being confirmed. Pro turns on as soon as it goes through; refresh this page in a minute or two.' },
  failed: { text: 'The payment didn’t go through. You can try again below.', error: true },
  error: { text: 'Billing couldn’t be opened just now. Please try again in a few minutes.', error: true },
};

/** Runs an async action with a busy flag and an error message, so every button can show progress. */
function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const run = async (id: string, fn: () => Promise<string | void>) => {
    setBusy(id); setMessage(null);
    try { const text = await fn(); if (text) setMessage({ text }); }
    catch (e) { if ((e as Error).name !== 'AbortError') setMessage({ text: (e as Error).message, error: true }); }
    finally { setBusy(null); }
  };
  return { busy, message, setMessage, run };
}

export function Settings({ user }: { user: User }) {
  const { repo, desk, projects, examples, upsert } = useData(user);
  const all = projects && examples ? [...projects, ...examples] : null;
  const [moreImages, setMoreImages] = useState(false);
  const quota = useQuota();
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [progress, setProgress] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const { busy, message, setMessage, run } = useAction();

  const loadStorage = () => fetch('/api/storage').then((r) => (r.ok ? r.json() : Promise.reject(new Error('Couldn’t load storage details.'))))
    .then(setStorage).catch((e: Error) => setMessage({ text: e.message, error: true }));
  async function loadMoreImages() {
    if (!storage?.next) return;
    setMoreImages(true);
    try {
      const page: StorageInfo = await fetch(`/api/storage?cursor=${encodeURIComponent(storage.next)}`).then((r) => r.json());
      setStorage((s) => s && { ...s, images: [...s.images, ...page.images], next: page.next });
    } finally { setMoreImages(false); }
  }
  // Every project's id and name, a page at a time; the projects themselves load one by one while zipping.
  async function everyProject() {
    const list: { id: string; name: string }[] = [];
    for (const examples of [false, true]) {
      let cursor: string | null = null;
      do { const page = await repo.list({ examples, cursor }); list.push(...page.items); cursor = page.next; } while (cursor);
    }
    return list;
  }
  useEffect(() => { if (user) { void refreshUsage(); void loadStorage(); } }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const url = new URL(location.href), billing = BILLING[url.searchParams.get('billing') ?? ''];
    if (!billing) return;
    setMessage(billing);
    url.searchParams.delete('billing'); // so a reload doesn't repeat it
    history.replaceState(history.state, '', url);
  }, [setMessage]);

  const pickedSize = storage?.images.filter((i) => picked.includes(i.key)).reduce((n, i) => n + i.size, 0) ?? 0;
  const counter = (label: string, unit = 'images') => (done: number, total: number) => setProgress(`${label} ${done} of ${total} ${unit}…`);

  return (
    <Tooltip.Provider delayDuration={300}>
      <div className="shell">
        <Sidebar user={user} desk={desk} recent={projects} active="settings" />
        <div className="shell-main">
        {user && <StorageBanner />}
        <main className="home-in settings">
          <h1 className="set-h1">Settings</h1>
          {message && <div className={`banner ${message.error ? 'error' : ''}`} role="status">{message.text}</div>}

          <section className="set-sec" id="appearance">
            <h2>Appearance</h2>
            <div className="set-row"><span>Theme</span><ThemeChoice /></div>
          </section>

          {user && !(quota.unlimited && !quota.billing) && (
            <section className="set-sec" id="plan">
              <h2>Plan</h2>
              {quota.used === null ? <p className="muted"><Spinner /> Loading…</p> : quota.plan === 'pro' ? (
                <>
                  <p>You’re on <b>Pro</b>{quota.source === 'grant' ? ' (granted by support)' : ''}: {mb(quota.limit)} of cloud storage.
                    {quota.graceEnds ? ` Your last payment failed. Pro stays on until ${new Date(quota.graceEnds).toLocaleDateString()}.`
                      : quota.periodEnd ? ` ${quota.cancelAtPeriodEnd ? 'Ends' : 'Renews'} on ${new Date(quota.periodEnd).toLocaleDateString()}.` : ''}</p>
                  {quota.source === 'subscription' && <a className="btn sec" href="/api/billing/portal">Manage billing</a>}
                </>
              ) : (
                <>
                  {quota.billing ? <>
                    <p>You’re on the <b>Free</b> plan: {mb(quota.limit)} of cloud storage. Every feature is included. Pro adds storage (50 GB), nothing else.</p>
                    <div className="row-start"><a className="btn pri" href="/api/billing/checkout?plan=monthly">Go Pro · ${PLANS.monthly.launch}/month</a><a className="btn sec" href="/pricing">See plans</a></div>
                  </> : <p>Your account has {mb(quota.limit)} of storage.</p>}
                </>
              )}
            </section>
          )}

          {user && (
            <section className="set-sec" id="storage">
              <h2>Storage</h2>
              <StorageBar />
              {!storage ? <p className="muted"><Spinner /> Loading storage…</p> : <>
                <h3>By project</h3>
                <ul className="sizes">{storage.projects.map((p) => <li key={p.id}><span className="ell">{p.name}</span><span>{mb(p.size)} text</span></li>)}</ul>
                <h3>Largest images</h3>
                {storage.images.length === 0 ? <p className="muted">No uploaded images yet.</p> : <>
                  <ul className="files">
                    {storage.images.map((i) => (
                      <li key={i.key}><label>
                        <input type="checkbox" checked={picked.includes(i.key)} onChange={(e) => setPicked(e.target.checked ? [...picked, i.key] : picked.filter((k) => k !== i.key))} />
                        <img src={i.src} alt="" loading="lazy" />
                        <span className="ell">{i.projects.join(', ') || 'Not used on any card'}</span><b>{mb(i.size)}</b>
                      </label></li>
                    ))}
                  </ul>
                  {storage.next && <button className="btn sec sm" onClick={loadMoreImages} disabled={moreImages} aria-busy={moreImages}>{moreImages && <Spinner />}Show more images</button>}
                  <div className="row-start sticky-act">
                    <button className="btn danger-btn" disabled={!picked.length || busy === 'delete-images'} onClick={() => run('delete-images', async () => {
                      if (!confirm(`Delete ${picked.length} image${picked.length > 1 ? 's' : ''}? The cards showing them are removed too. This can’t be undone.`)) return;
                      const res = await fetch('/api/storage', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keys: picked }) });
                      if (!res.ok) throw new Error((await res.json()).error);
                      setPicked([]); await Promise.all([loadStorage(), refreshUsage()]);
                      return `Deleted. Freed ${mb((await res.json()).freed)}.`;
                    })}>{busy === 'delete-images' ? <Spinner /> : <Trash2 size={16} />}Delete {picked.length || ''} selected</button>
                    {picked.length > 0 && quota.used !== null && <span className="muted">Frees {mb(pickedSize)}.{!quota.unlimited && ` You’d be at ${mb(Math.max(0, quota.used - pickedSize))} of ${mb(quota.limit)}.`}</span>}
                  </div>
                </>}
              </>}
            </section>
          )}

          <section className="set-sec" id="export">
            <h2>Export and import</h2>
            <p>Download every project with its images as a zip. It works offline, and you can import it here or into your own self-hosted copy.</p>
            <div className="row-start">
              <button className="btn pri" disabled={!all || !!busy} onClick={() => run('export', async () => {
                setProgress('Preparing…');
                await exportProjects(await everyProject(), repo.get, counter('Zipping', 'projects'));
                setProgress(''); return 'Export saved.';
              })}>{busy === 'export' ? <Spinner /> : <Download size={16} />}Download everything</button>
              <label className={`btn sec${busy ? ' disabled' : ''}`}>
                {busy === 'import' ? <Spinner /> : <Upload size={16} />}Import
                <input type="file" accept=".zip,.json" hidden disabled={!!busy} onChange={(e) => {
                  const file = e.target.files?.[0]; e.target.value = '';
                  if (file) void run('import', async () => {
                    const added = await importFile(file, repo, counter('Uploading'));
                    added.forEach(upsert); setProgress('');
                    return `Imported ${added.length} project${added.length > 1 ? 's' : ''}.`;
                  });
                }} />
              </label>
              {progress && <span className="muted"><Spinner /> {progress}</span>}
            </div>
            {all && all.length > 0 && (
              <ul className="sizes">{all.map((p) => (
                <li key={p.id}><span className="ell">{p.name}</span>
                  <button className="btn sm" disabled={!!busy} onClick={() => run(`export-${p.id}`, async () => { await exportProjects([p], repo.get, counter('Zipping', 'projects'), `${p.name}.zip`); setProgress(''); })}>
                    {busy === `export-${p.id}` ? <Spinner /> : <Download size={14} />}Export</button></li>
              ))}</ul>
            )}
          </section>

          {user && !user.local && (
            <section className="set-sec danger" id="delete">
              <h2>Delete account</h2>
              <p>Deletes every project, image and share link from our servers right away. Download everything first if you want a copy. If you have an active subscription, cancel it in Manage billing first.</p>
              <label className="stack-sm"><span className="lbl">Type DELETE to confirm</span><input className="input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} /></label>
              <button className="btn danger-btn" disabled={confirmText !== 'DELETE' || busy === 'delete-account'} onClick={() => run('delete-account', async () => {
                const res = await fetch('/api/account', { method: 'DELETE' });
                if (!res.ok) throw new Error((await res.json()).error);
                await signOutUser();
              })}>{busy === 'delete-account' ? <Spinner /> : <Trash2 size={16} />}Delete my account</button>
            </section>
          )}
        </main>
        </div>
      </div>
    </Tooltip.Provider>
  );
}
