'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ReactFlowProvider, useReactFlow, useViewport, type XYPosition } from '@xyflow/react';
import { DropdownMenu, Tooltip } from 'radix-ui';
import { useHotkeys } from 'react-hotkeys-hook';
import Lightbox from 'yet-another-react-lightbox';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import Captions from 'yet-another-react-lightbox/plugins/captions';
import {
  ChevronLeft, Copy, Eye, UserPlus, Flag, Hand, Image as ImageIcon, Keyboard, LayoutDashboard, List, ListFilter, Maximize, Minus, MousePointer2, Plus, Redo2, Search, Undo2, Upload, X,
} from 'lucide-react';
import { goToStart, snapshot, useBoard } from '@/lib/store';
import { BoardSession } from '@/lib/board-session';
import { makeProject } from '@/lib/templates';
import { migrateNodes } from '@/lib/card-templates';
import { useData, type User } from '@/lib/use-data';
import { blockIfFull, isSafeImage, refreshUsage, SAFE_IMAGE_TYPES, useQuota } from '@/lib/quota';
import { KINDS, STATUSES, cardImages, mapImageSrcsAsync, type CardData, type CardNode, type Kind, type Project } from '@/lib/types';
import { Board } from './board';
import { FilterMenu } from './filter-bar';
import { filterCount, NO_FILTER, type Filter } from '@/lib/filter';
import { BoardMenu } from './board-menu';
import { focusTitleNext, Inspector } from './inspector';
import { Gallery, Outline, withImage } from './views';
import { NewProject, Onboarding, Palette, QuotaDialog, type PaletteItem } from './dialogs';
import { Account, DeskSymbol, PlanBadge, Spinner, StorageBanner, Tip } from './ui';
import { ShareButton } from './share';
import { ThemeToggle } from './theme';
import { InviteDialog, PeerAvatars, PeerLayer, usePresence, useSession } from './collab';

type View = 'board' | 'outline' | 'images';
// The toolbar's card types and their one-letter shortcuts.
const DOCK: [Kind, string][] = [['note', 'N']];

function ZoomPane({ fit, toStart }: { fit: () => void; toStart: () => void }) {
  const rf = useReactFlow();
  const { zoom } = useViewport();
  return (
    <div className="fl pane zoom" role="group" aria-label="Zoom">
      <Tip label="Zoom out  ⌘−"><button className="ib sm" onClick={() => rf.zoomOut({ duration: 200 })} aria-label="Zoom out"><Minus size={16} /></button></Tip>
      <Tip label="Zoom to 100%  ⇧0"><button className="zv" onClick={() => rf.zoomTo(1, { duration: 200 })}>{Math.round(zoom * 100)}%</button></Tip>
      <Tip label="Zoom in  ⌘+"><button className="ib sm" onClick={() => rf.zoomIn({ duration: 200 })} aria-label="Zoom in"><Plus size={16} /></button></Tip>
      <Tip label="Fit board  ⇧1"><button className="ib sm" onClick={fit} aria-label="Fit board"><Maximize size={15} /></button></Tip>
      <span className="zsep" />
      <Tip label="Go to start  Home"><button className="btn sm zstart" onClick={toStart}><Flag size={14} />Start</button></Tip>
    </div>
  );
}
const VIEWS = [['board', 'Board', LayoutDashboard], ['outline', 'Outline', List], ['images', 'Images', ImageIcon]] as const;

type Shared = { code: string; project: Project };
type Props = { user: User; projectId?: string; shared?: Shared };

export function Workspace(props: Props) {
  return <ReactFlowProvider><Tooltip.Provider delayDuration={300}><App {...props} /></Tooltip.Provider></ReactFlowProvider>;
}

function App({ user, projectId, shared }: Props) {
  const [session, setSession] = useState<BoardSession | null>(null);
  const saveState = useSession(session, (s) => s.state, 'saved' as const);
  const sessionError = useSession(session, (s) => s.error?.message, undefined);
  const role = useSession(session, (s) => s.role, 'owner' as const);
  const readOnly = !!shared || role === 'viewer';
  const router = useRouter();
  const rf = useReactFlow();
  const { repo, desk, saveDesk, projects: mine, examples, upsert } = useData(user);
  const projects = [...(mine ?? []), ...(examples ?? [])];
  const [current, setCurrent] = useState<string | null>(null);
  const [view, setView] = useState<View>('board');
  const [tool, setTool] = useState<'select' | 'pan'>('select');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const [inspector, setInspector] = useState(false);
  const [dialog, setDialog] = useState<null | 'desk' | 'new' | 'palette'>(null);
  const [lightbox, setLightbox] = useState(-1);
  const [toast, setToast] = useState<{ text: string; undo?: boolean; error?: boolean; busy?: boolean } | null>(null);
  const [name, setName] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [copying, setCopying] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const outlineSearch = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState<Project | null>(null);
  const project = shared?.project ?? (opened?.id === current ? opened : undefined);
  const [shareOpen, setShareOpen] = useState(false);
  const nodes = useBoard((s) => s.nodes);
  const selected = nodes.filter((n) => n.selected);
  const images = withImage(nodes);
  // Every picture on the board, card by card; a card with several pictures has several slides.
  const slides = images.flatMap((n) => {
    const list = cardImages(n.data);
    return list.map((im, k) => ({ src: im.src, alt: n.data.summary || n.data.title, title: list.length > 1 ? `${n.data.title} · ${k + 1} of ${list.length}` : n.data.title, description: n.data.summary }));
  });
  const slideOf = (card: number, k = 0) => card < 0 ? -1 : images.slice(0, card).reduce((a, n) => a + cardImages(n.data).length, 0) + k;
  const hasStart = nodes.some((n) => n.data.start);

  const notify = (text: string, opts: { undo?: boolean; error?: boolean } = {}) => {
    setToast({ text, ...opts });
    setTimeout(() => setToast((t) => (t?.text === text ? null : t)), opts.error ? 6000 : 3500);
  };

  // Open the project from the URL once projects have loaded; unknown ids go back to the projects page.
  useEffect(() => {
    if (shared) { if (current !== shared.project.id) { useBoard.getState().load(migrateNodes(shared.project.nodes).nodes, shared.project.edges); setCurrent(shared.project.id); } return; }
    if (!projectId || current === projectId) return;
    let live = true;
    // The board is a document kept in step with the server (see lib/board-session.ts): open it, show it, keep saving it.
    const id = projectId;
    const s = new BoardSession({ sync: (body) => repo.sync(id, body), ticket: () => repo.ticket(id) }, {
      onQuota: () => useQuota.setState({ dialog: true }),
      onLost: () => notify('You no longer have access to this board.', { error: true }),
    });
    Promise.all([repo.get(id), s.open()]).then(([p]) => {
      if (!live) return;
      if (!p) { router.replace('/app'); return; }
      s.role = p.role ?? 'owner';
      s.bind(useBoard);
      // Boards saved in the old card format are converted on open (and saved, as any edit is).
      const { nodes: migrated, changed } = migrateNodes(useBoard.getState().nodes);
      if (changed && s.writable) useBoard.setState({ nodes: migrated });
      s.undo.clear();
      setOpened(p);
      setName(s.name || p.name);
      setCurrent(p.id);
      setSession(s);
      void s.connect(); // live editing and cursors, when the board is shared with someone and a relay is set up
    }).catch((e) => {
      if (!live) return;
      if ((e as { status?: number }).status === 404) router.replace('/app');
      else notify(`Couldn’t open the project: ${(e as Error).message}`, { error: true });
    });
    return () => { live = false; setSession(null); void s.close(); };
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the project list's entry (name, preview) up to date after each save, and the name after others rename it.
  useEffect(() => {
    if (!session) return;
    const onVisible = () => session.visibility(document.hidden);
    document.addEventListener('visibilitychange', onVisible);
    const off = session.on(() => {
      if (document.activeElement?.classList.contains('bc-t') === false || !document.activeElement) setName(session.name || '');
      if (session.state !== 'saved' || !opened) return;
      const p = { ...opened, ...snapshot(), name: session.name, updatedAt: Date.now() };
      upsert(p);
    });
    return () => { off(); document.removeEventListener('visibilitychange', onVisible); };
  }, [session, opened]); // eslint-disable-line react-hooks/exhaustive-deps

  usePresence(session, boardRef);

  useEffect(() => { if (user) void refreshUsage(); }, [user]);
  const full = () => readOnly || (!!user && blockIfFull());

  // Copy a shared (read-only) board into your own storage, re-uploading its images there.
  async function makeCopy() {
    if ((!shared && !opened) || (user && blockIfFull())) return;
    setCopying(true);
    setToast({ text: 'Copying the board…', busy: true });
    try {
      const source = shared?.project ?? { ...opened!, ...snapshot(), name };
      const nodes = await Promise.all(source.nodes.map(async (n) => {
        return { ...n, data: await mapImageSrcsAsync(n.data, async (from) => {
          if (!from.startsWith('/api/images/')) return from;
          // Copies are stored, and counted, as the copier's own.
          const blob = await (await fetch(from.includes('?') ? from : `${from}?raw`)).blob();
          return repo.upload(new File([blob], `image.${blob.type.split('/')[1].replace('jpeg', 'jpg')}`, { type: blob.type }));
        }) };
      }));
      const copy: Project = { id: crypto.randomUUID(), name: `${source.name} (copy)`, nodes, edges: source.edges, updatedAt: Date.now() };
      await repo.save(copy);
      router.push(`/app/p/${copy.id}`);
    } catch (e) { notify(`Couldn’t copy: ${(e as Error).message}`, { error: true }); setCopying(false); }
  }

  async function createProject(template: string, name: string) {
    if (full()) return;
    const p = makeProject(template, name);
    await repo.save(p);
    upsert(p);
    setDialog(null);
    router.push(`/app/p/${p.id}`);
  }

  const center = (): XYPosition => {
    const r = boardRef.current!.getBoundingClientRect();
    let p = rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    p = { x: Math.round(p.x - 112), y: Math.round(p.y - 46) };
    // Step down until the spot is free, so new cards never land on top of existing ones.
    const busy = (q: XYPosition) => useBoard.getState().nodes.some((n) => Math.abs(n.position.x - q.x) < 240 && Math.abs(n.position.y - q.y) < (n.measured?.height ?? 92) + 16);
    while (busy(p)) p = { ...p, y: p.y + 40 };
    return p;
  };

  function addCard(kind: Kind, position = center(), extra: Partial<CardData> = {}) {
    if (full()) return;
    const node: CardNode = {
      id: crypto.randomUUID(), type: 'card', position,
      data: { kind, title: '', ...(kind === 'claim' && { status: 'question' }), ...(kind === 'person' && { shape: 'circle' }), ...extra },
    };
    useBoard.getState().addNode(node);
    setView('board');
    focusTitleNext(node.id);
    if (kind !== 'image') setInspector(true);
  }

  async function addImages(all: File[], at = center()) {
    const files = all.filter(isSafeImage);
    if (files.length < all.length) notify('Only JPEG, PNG, WebP and GIF images can be added.', { error: true });
    if (!files.length || full()) return;
    try {
      for (const [i, file] of files.entries()) {
        const label = files.length > 1 ? `Uploading ${i + 1} of ${files.length}` : `Uploading ${file.name}`;
        setToast({ text: `${label}…`, busy: true });
        const src = await repo.upload(file, (f) => setToast({ text: `${label} · ${Math.round(f * 100)}%`, busy: true }), current ?? undefined);
        addCard('image', i ? { x: at.x + i * 248, y: at.y } : at, { title: file.name, src });
      }
      notify(`${files.length} image${files.length > 1 ? 's' : ''} added`);
    } catch (e) { notify(`Upload failed: ${(e as Error).message}`, { error: true }); }
  }

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (files.length) { e.preventDefault(); void addImages(files); }
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  });

  function focusCard(id: string) {
    setView('board');
    useBoard.getState().select([id]);
    requestAnimationFrame(() => rf.fitView({ nodes: [{ id }], maxZoom: 1, duration: 300 }));
  }

  // Opening the inspector pans just enough to keep the selection visible; closing restores the view.
  const savedView = useRef<ReturnType<typeof rf.getViewport> | null>(null);
  useEffect(() => {
    if (!inspector) { if (savedView.current) rf.setViewport(savedView.current, { duration: 250 }); savedView.current = null; return; }
    const id = useBoard.getState().nodes.find((n) => n.selected)?.id;
    const rect = id && document.querySelector(`.react-flow__node[data-id="${id}"]`)?.getBoundingClientRect();
    const overlap = rect ? rect.right - (window.innerWidth - 440) + 32 : 0;
    if (overlap > 0) { const vp = rf.getViewport(); savedView.current = vp; rf.setViewport({ ...vp, x: vp.x - overlap }, { duration: 250 }); }
  }, [inspector]); // eslint-disable-line react-hooks/exhaustive-deps

  const undo = () => session?.undo.undo(), redo = () => session?.undo.redo();
  const fit = () => rf.fitView({ maxZoom: 1, padding: 0.15, duration: 300 });

  // Familiar shortcuts (Figma / Notion / Miro conventions). Ignored while typing in fields.
  const hk = { preventDefault: true };
  useHotkeys('mod+k', () => setDialog('palette'), { ...hk, enableOnFormTags: true });
  // Search and filter, shared by the board and the outline so both show the same cards.
  const findBar = (ref: React.RefObject<HTMLInputElement | null>, cls: string) => (
      <div className={`pane find ${cls}`}>
        <label className={`field search${query ? ' focus' : ''}`}>
          <Search size={16} /><input ref={ref} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search board" aria-label="Search this board" />
          {query ? <button className="ib xs" onClick={() => setQuery('')} aria-label="Clear search"><X size={14} /></button> : <kbd className="kbd">⌘F</kbd>}
        </label>
        <FilterMenu filter={filter} setFilter={setFilter} query={query} dims={cls === 'fl'}>
          <button className={`btn sm${filterCount(filter) ? ' on' : ''}`} title="Filter by type, section, status or tag"><ListFilter size={15} />Filter{filterCount(filter) > 0 && <span className="fcount">{filterCount(filter)}</span>}</button>
        </FilterMenu>
      </div>
  );
  const focusSearch = () => { if (view === 'outline') outlineSearch.current?.focus(); else { setView('board'); searchRef.current?.focus(); } };

  useHotkeys('mod+f', focusSearch, hk);
  useHotkeys('n', () => addCard('note'), hk);
  useHotkeys('i', () => fileRef.current?.click(), hk);
  useHotkeys('v', () => setTool('select'));
  useHotkeys('h', () => setTool('pan'));
  useHotkeys('mod+z', () => !readOnly && undo(), hk);
  useHotkeys('mod+shift+z, mod+y', () => !readOnly && redo(), hk);
  useHotkeys('mod+a', () => useBoard.getState().select(useBoard.getState().nodes.map((n) => n.id)), hk);
  const duplicate = (ids: string[]) => {
    if (full()) return;
    const copies = useBoard.getState().nodes.filter((n) => ids.includes(n.id)).map((n) => ({ ...n, id: crypto.randomUUID(), position: { x: n.position.x + 24, y: n.position.y + 24 }, data: structuredClone(n.data) }));
    useBoard.setState((st) => ({ nodes: [...st.nodes.map((n) => ({ ...n, selected: false })), ...copies.map((c) => ({ ...c, selected: true }))] }));
  };
  useHotkeys('mod+d', () => duplicate(selected.map((n) => n.id)), hk);
  useHotkeys('shift+2', () => selected.length && rf.fitView({ nodes: selected.map((n) => ({ id: n.id })), maxZoom: 1.2, duration: 300 }));
  useHotkeys('enter', () => selected.length === 1 && setInspector(true));
  useHotkeys('escape', (e) => {
    // Escape closes the innermost thing first: a menu, popover or dialog that handled it closes itself and nothing else.
    if (e.defaultPrevented || document.querySelector('[data-radix-popper-content-wrapper], [role=dialog][data-state=open], .note-dlg')) return;
    (document.activeElement as HTMLElement | null)?.blur();
    if (inspector) setInspector(false); else if (query) setQuery(''); else useBoard.getState().select([]);
  }, { enableOnFormTags: true });
  useHotkeys('shift+1', fit);
  const toStart = () => { setView('board'); requestAnimationFrame(() => { if (!goToStart(rf)) { fit(); notify('No start card yet. Open a card and press the flag to make it the start.'); } }); };
  useHotkeys('home', toStart);
  useHotkeys('shift+0', () => rf.zoomTo(1, { duration: 200 }));
  useHotkeys('mod+equal', () => rf.zoomIn({ duration: 200 }), hk);
  useHotkeys('mod+minus', () => rf.zoomOut({ duration: 200 }), hk);
  useHotkeys('mod+u', () => fileRef.current?.click(), hk);
  useHotkeys('mod+1', () => setView('board'), hk);
  useHotkeys('mod+2', () => setView('outline'), hk);
  useHotkeys('mod+3', () => setView('images'), hk);

  const paletteItems: PaletteItem[] = [
    { id: 'new-note', group: 'Create', label: 'New note', hint: 'N', run: () => addCard('note') },
    { id: 'upload', group: 'Create', label: 'Upload images', hint: '⌘U', run: () => fileRef.current?.click() },
    { id: 'new-project', group: 'Create', label: 'New project', run: () => setDialog('new') },
    { id: 'board', group: 'View', label: 'Board', hint: '⌘1', run: () => setView('board') },
    { id: 'outline', group: 'View', label: 'Outline', hint: '⌘2', run: () => setView('outline') },
    { id: 'images', group: 'View', label: 'Images', hint: '⌘3', run: () => setView('images') },
    { id: 'fit', group: 'View', label: 'Fit board to screen', hint: '⇧1', run: fit },
    ...(hasStart ? [{ id: 'start', group: 'View', label: 'Go to start', hint: 'Home', run: toStart }] : []),
    { id: 'zoom', group: 'View', label: 'Zoom to 100%', hint: '⇧0', run: () => rf.zoomTo(1) },
    { id: 'search', group: 'Edit', label: 'Search this board', hint: '⌘F', run: focusSearch },
    { id: 'undo', group: 'Edit', label: 'Undo', hint: '⌘Z', run: undo },
    { id: 'redo', group: 'Edit', label: 'Redo', hint: '⇧⌘Z', run: redo },
    { id: 'desk', group: 'Edit', label: 'Rename desk or change symbol', run: () => setDialog('desk') },
    { id: 'home', group: 'View', label: 'All projects', run: () => router.push('/app') },
    ...nodes.map((n) => ({ id: `card-${n.id}`, group: 'Cards on this board', label: n.data.title || 'Untitled', run: () => focusCard(n.id) })),
    ...projects.filter((p) => p.id !== current).map((p) => ({ id: `p-${p.id}`, group: 'Projects', label: p.name, run: () => router.push(`/app/p/${p.id}`) })),
  ];

  const saveLabel = saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Not saved' : saveState === 'offline' ? 'Offline' : 'Saved';
  return (
    <div className="app">
      <main className="main">
        {readOnly && (
          <div className="viewonly" role="status"><Eye size={18} /><span><b>View only.</b> {shared ? 'Make a copy to change it.' : 'You were invited to view this board. Make a copy to change your own.'}</span>
            {!user && <Link href="/app" className="btn sec sm push">Open the app</Link>}</div>
        )}
        {user && !readOnly && <StorageBanner />}
        <header className="top2 bh">
          <Tip label="All projects"><Link href="/app" className="ib back-btn" aria-label="All projects"><ChevronLeft size={18} /></Link></Tip>
          <nav className="bc" aria-label="Breadcrumb">
            {desk && <Link href="/app" className="bc-desk"><DeskSymbol desk={desk} size={26} /><span className="ell">{desk.name}</span></Link>}
            <span className="bc-sl" aria-hidden="true">/</span>
            {project && <input className="bc-t" value={shared ? project.name : name} aria-label="Project name" readOnly={readOnly} size={Math.max(8, (shared ? project.name : name).length)}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              onBlur={() => session?.setName(name.trim() || session.name)} />}
          </nav>
          <div className="seg bh-mid" role="tablist" aria-label="View">
            {VIEWS.map(([id, label, Icon]) => <button key={id} role="tab" aria-selected={view === id} className={view === id ? 'on' : ''} onClick={() => setView(id)}><Icon size={16} />{label}</button>)}
          </div>
          <div className="top-r">
            <PeerAvatars session={session} />
            {readOnly ? <button className="btn pri sm" onClick={makeCopy} disabled={copying} aria-busy={copying}>{copying ? <Spinner /> : <Copy size={16} />}Make a copy</button> : <>
              {user && <span className={`save-state ${saveState}`} role="status" title={sessionError}>{saveState === 'saving' ? <Spinner size={12} /> : <i className="dot-s" />}{saveLabel}</span>}
              <Tip label="Undo  ⌘Z"><button className="ib" onClick={() => undo()} aria-label="Undo"><Undo2 size={17} /></button></Tip>
              <Tip label="Redo  ⇧⌘Z"><button className="ib" onClick={() => redo()} aria-label="Redo"><Redo2 size={17} /></button></Tip>
              {project && user && !user.local && role === 'owner' && <button className="btn sm" onClick={() => setInviteOpen(true)}><UserPlus size={16} />Invite</button>}
              {project && role === 'owner' && <ShareButton project={project} signedIn={!!user} open={shareOpen} setOpen={setShareOpen}
                onChange={(code) => { const p = { ...project, shared: code }; setOpened(p); upsert(p); }} />}
            </>}
            <ThemeToggle />
            {user && !readOnly && <PlanBadge />}
            <Account user={user} onDesk={() => setDialog('desk')} compact />
          </div>
        </header>

        <section className="content" ref={boardRef}>
          {!current && <div className="loading-board" role="status"><Spinner size={22} />Opening board…</div>}
          <div className="layer" style={{ visibility: view === 'board' ? 'visible' : 'hidden' }}>
            <BoardMenu readOnly={readOnly} onOpen={() => setInspector(true)} onAdd={(k, p) => addCard(k, p)} onUpload={() => fileRef.current?.click()} onDuplicate={duplicate}>
            <Board key={current} readOnly={readOnly} query={query} filter={filter} tool={tool} onOpen={() => setInspector(true)} onAddAt={(p) => addCard('note', p)} onDropFiles={addImages}
              onDelete={(n) => n > 0 && notify(`Deleted ${n} item${n > 1 ? 's' : ''}`, { undo: true })}>
              <PeerLayer session={session} />
            </Board>
            </BoardMenu>

            {findBar(searchRef, 'fl')}
            <ZoomPane fit={fit} toStart={toStart} />
            <div className="fl br"><Tip label="Keyboard shortcuts  ⌘K"><button className="ib pane" onClick={() => setDialog('palette')} aria-label="Shortcuts and commands"><Keyboard size={18} /></button></Tip></div>

            {!readOnly && (
              <div className="fl pane dock" role="toolbar" aria-label="Add to the board">
                <Tip label="Select  V"><button className={`ib${tool === 'select' ? ' on' : ''}`} aria-pressed={tool === 'select'} onClick={() => setTool('select')} aria-label="Select"><MousePointer2 size={19} /><span className="k">V</span></button></Tip>
                <Tip label="Pan  H"><button className={`ib${tool === 'pan' ? ' on' : ''}`} aria-pressed={tool === 'pan'} onClick={() => setTool('pan')} aria-label="Pan"><Hand size={19} /><span className="k">H</span></button></Tip>
                <span className="sep" />
                {DOCK.map(([k, key]) => {
                  const Icon = KINDS[k].icon;
                  return <Tip key={k} label={`New note  ${key}`}><button className="ib" onClick={() => addCard(k)} aria-label="New note"><Icon size={19} /><span className="k">{key}</span></button></Tip>;
                })}
                <span className="sep" />
                <Tip label="Upload images  I"><button className="ib" onClick={() => fileRef.current?.click()} aria-label="Upload images"><Upload size={19} /><span className="k">I</span></button></Tip>
              </div>
            )}

            {inspector && view === 'board' && <Inspector readOnly={readOnly} onClose={() => setInspector(false)} onViewImage={(id, k) => setLightbox(slideOf(images.findIndex((x) => x.id === id), k))} onFocus={focusCard} onDeleted={() => { setInspector(false); notify('Deleted 1 item', { undo: true }); }}
              uploadImage={async (id, file, onProgress) => {
                if (full()) throw new Error('Your storage is full.');
                const src = await repo.upload(file, onProgress, current ?? undefined);
                const n = useBoard.getState().nodes.find((x) => x.id === id);
                if (n && !n.data.title) useBoard.getState().updateNode(id, { title: file.name });
                return src;
              }} />}
            {project && !nodes.length && !readOnly && (
              <div className="pane welcome">
                <h2>Start your board</h2>
                <p>Put down what you know, connect it, and mark what’s proven. You can change everything later.</p>
                <ol className="wsteps">
                  <li><span className="n n1">1</span><span><b>Add a card</b><span>A person, event, claim or source</span></span><kbd className="kbd">N</kbd></li>
                  <li><span className="n n2">2</span><span><b>Drag from one card to another</b><span>Then name the connection</span></span></li>
                  <li><span className="n n3">3</span><span><b>Mark each claim</b><span>Verified, alleged, hypothesis or open</span></span></li>
                </ol>
                <div className="wa">
                  <button className="btn pri" onClick={() => addCard('note')}><Plus size={16} />Add a card</button>
                  <button className="btn sec" onClick={() => fileRef.current?.click()}><ImageIcon size={16} />Upload images</button>
                  <Link className="btn" href="/app">Open an example</Link>
                </div>
              </div>
            )}
          </div>
          {view === 'outline' && <div className="layer scroll"><Outline onShow={focusCard} onOpen={(id) => { focusCard(id); setInspector(true); }} query={query} filter={filter} onClear={() => { setQuery(''); setFilter({ ...NO_FILTER, hide: filter.hide }); }} findBar={findBar(outlineSearch, 'ofind')} /></div>}
          {view === 'images' && <div className="layer scroll"><Gallery onOpen={(i) => setLightbox(slideOf(i))} onUpload={() => fileRef.current?.click()} /></div>}
        </section>
      </main>

      <input ref={fileRef} type="file" accept={SAFE_IMAGE_TYPES.join(",")} multiple hidden onChange={(e) => { void addImages([...(e.target.files ?? [])]); e.target.value = ''; }} />
      {dialog === 'desk' && desk && <Onboarding open initial={desk} signedIn={!!user} editOnly onDone={async (d) => { setDialog(null); await saveDesk(d); }} />}
      {current && role === 'owner' && <InviteDialog projectId={current} open={inviteOpen} onOpenChange={setInviteOpen} onChanged={(n) => { if (n) void session?.connect(); }} />}
      <QuotaDialog onManage={() => router.push('/app/settings')} />
      <NewProject open={dialog === 'new'} onOpenChange={(o) => setDialog(o ? 'new' : null)} onCreate={createProject} />
      <Palette open={dialog === 'palette'} onOpenChange={(o) => setDialog(o ? 'palette' : null)} items={paletteItems} />
      <Lightbox open={lightbox >= 0} index={lightbox} close={() => setLightbox(-1)} plugins={[Zoom, Captions]}
        slides={slides} />
      {toast && (
        <div role="status" className={`toast${toast.error ? ' error' : ''}`}>
          {toast.busy && <Spinner />}{toast.text}
          {toast.undo && <button className="btn sm" onClick={() => { undo(); setToast(null); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}
