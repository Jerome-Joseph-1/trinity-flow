import { createStore, del, entries, get, getMany, set, setMany, values } from 'idb-keyval';
import imageCompression from 'browser-image-compression';
import * as Y from 'yjs';
import type { Desk, Project } from './types';
import { boardDoc, decodeSync, readBoard, syncExchange, writeBoard } from './board-doc';
import type { Ticket } from './board-session';
import { summaryOf, type ProjectSummary } from './preview';
import { isSafeImage, refreshUsage, useQuota } from './quota';

// One interface, two backends: IndexedDB for signed-out use, the API when signed in.
export type Page = { items: ProjectSummary[]; next: string | null; total?: number };
export const PAGE_SIZE = 48;

export type Repo = {
  cloud: boolean;
  /** Summaries, newest first, a page at a time; `examples` lists the example projects instead. */
  list(opts?: { examples?: boolean; cursor?: string | null }): Promise<Page>;
  get(id: string): Promise<Project | null>;
  save(p: Project): Promise<void>;
  remove(id: string): Promise<void>;
  /** One sync exchange for a board's document (see lib/board-doc.ts). */
  sync(id: string, body: Uint8Array): Promise<Uint8Array>;
  /** A ticket for the board's live room; null when there is none. */
  ticket(id: string): Promise<Ticket | null>;
  /** Uploads an image; `projectId` stores it with that board (and its owner, when you are an invited editor). */
  upload(file: File, onProgress?: (fraction: number) => void, projectId?: string): Promise<string>;
  getDesk(): Promise<Desk | null>;
  saveDesk(d: Desk): Promise<void>;
};

const compress = async (file: File) => {
  if (!isSafeImage(file)) throw new Error('Use a JPEG, PNG, WebP or GIF image.');
  return file.type === 'image/gif' ? file : imageCompression(file, { maxSizeMB: 2, maxWidthOrHeight: 2400, useWebWorker: true });
};

const httpError = async (res: Response) => Object.assign(new Error((await res.json().catch(() => null))?.error ?? res.statusText), { status: res.status });
async function json<T>(res: Response): Promise<T> {
  if (res.status === 413) useQuota.setState({ dialog: true });
  if (!res.ok) throw await httpError(res);
  return res.json();
}

// Signed-out storage: whole projects under `project:<id>`, plus small summaries in their own store so the
// projects page never has to read every board (and its images) into memory.
const summaries = typeof indexedDB === 'undefined' ? undefined : createStore('askedin-flow-summaries', 'summaries');
async function allSummaries() {
  let list = await values<ProjectSummary>(summaries);
  if (!list.length) { // first run after this change: build them once from the stored projects
    const projects = (await entries<string, Project>()).filter(([k]) => String(k).startsWith('project:')).map(([, v]) => v);
    if (projects.length) { list = projects.map(summaryOf); await setMany(list.map((x) => [x.id, x]), summaries); }
  }
  // Summaries from before titled previews are rebuilt once from their projects.
  const old = list.filter((x) => !x.preview?.v);
  if (old.length) {
    const fresh = (await getMany<Project | undefined>(old.map((x) => `project:${x.id}`))).filter((p): p is Project => !!p).map(summaryOf);
    await setMany(fresh.map((x) => [x.id, x]), summaries);
    const byId = new Map(fresh.map((x) => [x.id, x]));
    list = list.map((x) => byId.get(x.id) ?? x);
  }
  return list;
}

// Signed-out boards are documents too, kept under `doc:<id>` next to their JSON snapshot (which the list,
// export and copies read). The exchange is the same one the server runs, minus the access checks.
async function storeDoc(id: string, doc: Y.Doc, base: Project | undefined) {
  const b = readBoard(doc);
  const p: Project = { ...(base ?? { id, name: '' }), id, name: b.name ?? base?.name ?? '', nodes: b.nodes, edges: b.edges, updatedAt: Date.now() };
  await setMany([[`doc:${id}`, Y.encodeStateAsUpdate(doc)], [`project:${id}`, p]]);
  await set(id, summaryOf(p), summaries);
  return p;
}
const localLock = new Map<string, Promise<unknown>>(); // one exchange at a time per board, as the server's row lock does
const locked = <T,>(id: string, f: () => Promise<T>) => {
  const run = (localLock.get(id) ?? Promise.resolve()).then(f, f);
  localLock.set(id, run.catch(() => {}));
  return run;
};

export const browserRepo: Repo = {
  cloud: false,
  list: async ({ examples = false, cursor } = {}) => {
    const all = (await allSummaries()).filter((p) => !!p.example === examples).sort((a, b) => b.updatedAt - a.updatedAt);
    const start = Number(cursor) || 0;
    return { total: all.length, items: all.slice(start, start + PAGE_SIZE), next: start + PAGE_SIZE < all.length ? String(start + PAGE_SIZE) : null };
  },
  get: async (id) => (await get<Project>(`project:${id}`)) ?? null,
  save: (p) => locked(p.id, async () => {
    const [stored, base] = await getMany<[Uint8Array | undefined, Project | undefined]>([`doc:${p.id}`, `project:${p.id}`]) as [Uint8Array | undefined, Project | undefined];
    const doc = boardDoc(stored ? undefined : base, stored);
    writeBoard(doc, { name: p.name, nodes: p.nodes, edges: p.edges });
    await storeDoc(p.id, doc, { ...base, ...p });
  }),
  remove: async (id) => { await del(`project:${id}`); await del(`doc:${id}`); await del(id, summaries); },
  sync: (id, body) => locked(id, async () => {
    const [stored, base] = await getMany([`doc:${id}`, `project:${id}`]) as [Uint8Array | undefined, Project | undefined];
    if (!base) throw Object.assign(new Error('Not found'), { status: 404 });
    const res = syncExchange(stored ?? null, () => ({ name: base.name, nodes: base.nodes, edges: base.edges }), decodeSync(body));
    if (res.changed) await storeDoc(id, res.doc, base);
    return res.reply;
  }),
  ticket: async () => null,
  upload: async (file) => imageCompression.getDataUrlFromFile(await compress(file)),
  getDesk: async () => (await get<Desk>('desk')) ?? null,
  saveDesk: (d) => set('desk', d),
};

export const cloudRepo: Repo = {
  cloud: true,
  list: ({ examples = false, cursor } = {}) =>
    fetch(`/api/projects?limit=${PAGE_SIZE}${examples ? '&examples=1' : ''}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`).then((r) => json<Page>(r)),
  get: async (id) => { const r = await fetch(`/api/projects/${id}`); return r.status === 404 ? null : json<Project>(r); },
  save: (p) => fetch(`/api/projects/${p.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) }).then(json).then(() => undefined),
  remove: (id) => fetch(`/api/projects/${id}`, { method: 'DELETE' }).then(json).then(() => undefined),
  sync: async (id, body) => {
    const res = await fetch(`/api/projects/${id}/sync`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: body as BodyInit });
    if (!res.ok) throw await httpError(res);
    return new Uint8Array(await res.arrayBuffer());
  },
  ticket: async (id) => {
    const res = await fetch(`/api/projects/${id}/live`, { cache: 'no-store' });
    if (!res.ok) throw await httpError(res);
    return res.json();
  },
  upload: async (file, onProgress, projectId) => {
    // Direct to storage: reserve + presign, PUT the bytes straight to the bucket, then confirm.
    const small = await compress(file);
    const type = small.type || file.type;
    const { key, url, src } = await json<{ key: string; url: string; src: string }>(await fetch('/api/uploads', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: file.name, type, size: small.size, projectId }),
    }));
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url);
      xhr.setRequestHeader('Content-Type', type);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
      xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
      xhr.onerror = () => reject(new Error('Upload failed. Check your connection.'));
      xhr.send(small);
    });
    await json(await fetch('/api/uploads/complete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }));
    void refreshUsage();
    return src;
  },
  getDesk: () => fetch('/api/desk').then((r) => json<Desk | null>(r)),
  saveDesk: (d) => fetch('/api/desk', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }).then(json).then(() => undefined),
};
