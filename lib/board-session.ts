import * as Y from 'yjs';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import type { Edge } from '@xyflow/react';
import { changedIds, decodeSync, edgesOf, encodeSync, metaOf, nodesOf, readBoard, readEdge, readNode, writeBoard, type Board } from './board-doc';
import { MAX_MESSAGE, MSG_AWARENESS, MSG_PULL, MSG_SYNC } from '@/live/protocol';
import type { CardNode } from './types';

/**
 * An open board in the browser. The Yjs document is the truth; the editor's store is a view of it.
 *
 *   editor change → store → only the changed fields are written to the document (origin LOCAL)
 *   document change from elsewhere → only the changed cards are replaced in the store
 *
 * Saving is a sync exchange with the API (or the browser's own storage when signed out): send what the
 * server may lack, receive what we lack. It runs shortly after each local change, and is the same whether
 * or not anyone else is on the board. When a live relay is configured and the board is shared, changes and
 * presence also travel through it at once; the API exchange still saves them.
 */
export const LOCAL = Symbol('local');
const FROM_SERVER = 'server', FROM_LIVE = 'live';

export type SaveState = 'saved' | 'saving' | 'error' | 'offline';
export type Ticket = { url: string | null; token?: string };
export type Transport = {
  /** One exchange: request body in, reply body out. Throws an Error with `status` for HTTP errors. */
  sync(body: Uint8Array): Promise<Uint8Array>;
  /** A ticket for the live room, or null/{url:null} when there is no live relay for this board. */
  ticket?(): Promise<Ticket | null>;
};
export type Presence = { cursor?: { x: number; y: number } | null; selection?: string[] };
export type Peer = Presence & { client: number; user: { email: string; name: string; color: string; role: string } };

type Store = {
  getState(): { nodes: CardNode[]; edges: Edge[] };
  setState(s: { nodes: CardNode[]; edges: Edge[] }): void;
  subscribe(f: (s: { nodes: CardNode[]; edges: Edge[] }) => void): () => void;
};

const SAVE_DELAY = 700, SAVE_MAX_WAIT = 3000, LIVE_FLUSH = 50, CURSOR_FLUSH = 80, HIDDEN_DISCONNECT = 3 * 60_000;
const UI_KEYS = ['selected', 'measured', 'dragging', 'resizing', 'className', 'zIndex', 'hidden'] as const;

/** Store entries whose content (not just selection or measuring) differs from the previous version. */
const nodeSame = (a: CardNode, b: CardNode) => a.position === b.position && a.data === b.data && a.width === b.width && a.height === b.height && a.type === b.type;
const edgeSame = (a: Edge, b: Edge) => a.source === b.source && a.target === b.target && a.sourceHandle === b.sourceHandle && a.targetHandle === b.targetHandle && a.label === b.label && a.data === b.data;

/** The previous list with content-identical entries replaced by their new objects, so writing the difference skips them by identity. */
function withSame<T extends { id: string }>(prev: readonly T[], next: readonly T[], same: (a: T, b: T) => boolean): T[] {
  if (prev.length === next.length) { // the usual case (drag, select, type): same entries, same order
    const out = new Array<T>(prev.length);
    let i = 0;
    for (; i < prev.length; i++) {
      const p = prev[i], n = next[i];
      if (n.id !== p.id) break;
      out[i] = n !== p && same(p, n) ? n : p;
    }
    if (i === prev.length) return out;
  }
  const byId = new Map(next.map((x) => [x.id, x]));
  return prev.map((p) => { const n = byId.get(p.id); return n && n !== p && same(p, n) ? n : p; });
}

export class BoardSession {
  readonly doc = new Y.Doc();
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  readonly undo: Y.UndoManager;
  role: 'owner' | 'editor' | 'viewer' = 'owner';
  state: SaveState = 'saved';
  error: { status?: number; message: string } | null = null;
  live: 'off' | 'connecting' | 'on' = 'off';
  private server: Uint8Array = new Uint8Array([0]); // the server's state vector at the last exchange
  private dirty = false;
  private inFlight: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private firstChange = 0;
  private listeners = new Set<() => void>();
  private unbind: (() => void) | null = null;
  private ws: WebSocket | null = null;
  private wsRetry = 0;
  private wsTimer: ReturnType<typeof setTimeout> | undefined;
  private outbox: Uint8Array[] = [];
  private outTimer: ReturnType<typeof setTimeout> | undefined;
  private presenceTimer: ReturnType<typeof setTimeout> | undefined;
  private hiddenTimer: ReturnType<typeof setTimeout> | undefined;
  private wantLive = false;
  private closed = false;

  constructor(private transport: Transport, private hooks: { onQuota?: () => void; onLost?: () => void } = {}) {
    this.undo = new Y.UndoManager([nodesOf(this.doc), edgesOf(this.doc), metaOf(this.doc)], { trackedOrigins: new Set([LOCAL]), captureTimeout: 400 });
    this.doc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin === FROM_SERVER || origin === FROM_LIVE) return;
      // Local edits and undo/redo: save soon, and pass on to the others at once.
      this.schedule();
      this.toLive(update);
    });
    this.awareness.on('update', ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
      if (origin !== 'local') {
        if (added.length) this.sendPresenceSoon(); // someone arrived: show ourselves to them
        return this.emit('presence');
      }
      // Our own cursor and selection go out only while someone is there to see them.
      if ([...added, ...updated, ...removed].includes(this.doc.clientID) && this.awareness.getStates().size > 1) this.sendPresenceSoon();
    });
  }

  get writable() { return this.role !== 'viewer'; }
  /** Subscribe to save and live state ('state'), or to other people's cursors and selections ('presence', frequent). */
  on(f: () => void, kind: 'state' | 'presence' = 'state') {
    const set = kind === 'state' ? this.listeners : this.presenceListeners;
    set.add(f);
    return () => { set.delete(f); };
  }
  private presenceListeners = new Set<() => void>();
  private emit(kind: 'state' | 'presence' = 'state') { for (const f of kind === 'state' ? this.listeners : this.presenceListeners) f(); }
  private set(state: SaveState, error: BoardSession['error'] = null) { this.state = state; this.error = error; this.emit(); }

  // ── Loading and saving ─────────────────────────────────────────────────────────────────────────────

  /** Loads the board (an exchange with nothing to send). Throws when it can't be opened. */
  async open() {
    await this.exchange(true);
    this.undo.clear();
    return readBoard(this.doc);
  }

  private schedule() {
    if (this.closed) return;
    this.dirty = true;
    const now = Date.now();
    if (!this.firstChange) this.firstChange = now;
    clearTimeout(this.timer);
    // Soon after typing pauses, and at least every few seconds while it doesn't.
    this.timer = setTimeout(() => void this.flush(), Math.max(0, Math.min(SAVE_DELAY, this.firstChange + SAVE_MAX_WAIT - now)));
    if (this.state === 'saved') this.set('saving');
  }

  /** Saves now; resolves when everything changed so far is saved (or failed). */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.inFlight) { await this.inFlight; if (this.dirty) return this.flush(); return; }
    if (!this.dirty) return;
    this.inFlight = this.exchange(false).finally(() => { this.inFlight = null; });
    await this.inFlight;
    if (this.dirty && this.state !== 'error') return this.flush();
  }

  private async exchange(loading: boolean) {
    this.dirty = false;
    this.firstChange = 0;
    const sv = Y.encodeStateVector(this.doc);
    const update = loading || !this.writable ? new Uint8Array() : Y.encodeStateAsUpdate(this.doc, this.server);
    if (!loading) this.set('saving');
    try {
      const reply = decodeSync(await this.transport.sync(encodeSync(sv, update)));
      Y.applyUpdate(this.doc, reply.update, FROM_SERVER);
      this.server = reply.sv;
      this.set(this.dirty ? 'saving' : 'saved');
      // Too big for the relay: tell the others to fetch it from the server.
      if (update.length > MAX_MESSAGE) this.sendLive(pullMessage());
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (loading) throw e;
      this.dirty = true; // keep it, to send with the next change or retry
      if (status === 413) { this.set('error', { status, message: (e as Error).message }); this.hooks.onQuota?.(); }
      else if (status === 403) { this.role = 'viewer'; this.set('error', { status, message: 'You can view this board but no longer edit it.' }); }
      else if (status === 404 || status === 401) { this.set('error', { status, message: 'You no longer have access to this board.' }); this.hooks.onLost?.(); }
      else if (status && status < 500) this.set('error', { status, message: (e as Error).message });
      else { this.set('offline', { status, message: 'Offline. Changes are kept and saved when the connection returns.' }); this.retryLater(); }
    }
  }

  private retryDelay = 2000;
  private retryLater() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.retryDelay = Math.min(this.retryDelay * 2, 30_000); void this.flush(); }, this.retryDelay);
  }

  /** Fetches what others saved (used when the relay says something too big for it was saved). */
  async pull() { this.dirty = true; await this.flush(); }

  // ── The editor's store ─────────────────────────────────────────────────────────────────────────────

  /** Shows the document in the store and keeps the two in step until unbound. */
  bind(store: Store) {
    this.unbind?.();
    const first = readBoard(this.doc);
    store.setState({ nodes: first.nodes, edges: first.edges });
    let prev = { nodes: store.getState().nodes, edges: store.getState().edges };
    let applying = false;

    const unsubscribe = store.subscribe((s) => {
      if (applying || (s.nodes === prev.nodes && s.edges === prev.edges)) return;
      if (this.writable) {
        writeBoard(this.doc, { nodes: s.nodes, edges: s.edges },
          { nodes: withSame(prev.nodes, s.nodes, nodeSame), edges: withSame(prev.edges, s.edges, edgeSame) }, LOCAL);
      }
      prev = { nodes: s.nodes, edges: s.edges };
    });

    const patch = <T extends { id: string }>(list: T[], ids: Set<string>, map: Y.Map<Y.Map<unknown>>, read: (id: string, m: Y.Map<unknown>) => T): T[] => {
      const out: T[] = [];
      for (const x of list) {
        if (!ids.has(x.id)) { out.push(x); continue; }
        const m = map.get(x.id);
        if (!(m instanceof Y.Map)) continue; // deleted elsewhere
        const fresh: Record<string, unknown> = read(x.id, m), old: Record<string, unknown> = x;
        for (const k of UI_KEYS) if (old[k] !== undefined) fresh[k] = old[k];
        out.push(fresh as T);
        ids.delete(x.id);
      }
      for (const id of ids) { const m = map.get(id); if (m instanceof Y.Map) out.push(read(id, m)); } // added elsewhere
      return out;
    };
    const onNodes = (events: Y.YEvent<Y.Map<unknown>>[], tr: Y.Transaction) => {
      if (tr.origin === LOCAL) return;
      const s = store.getState();
      applying = true;
      try { store.setState({ nodes: patch(s.nodes, changedIds(events as never, nodesOf(this.doc)), nodesOf(this.doc), readNode), edges: s.edges }); }
      finally { applying = false; }
      prev = { nodes: store.getState().nodes, edges: store.getState().edges };
    };
    const onEdges = (events: Y.YEvent<Y.Map<unknown>>[], tr: Y.Transaction) => {
      if (tr.origin === LOCAL) return;
      const s = store.getState();
      applying = true;
      try { store.setState({ nodes: s.nodes, edges: patch(s.edges, changedIds(events as never, edgesOf(this.doc)), edgesOf(this.doc), readEdge) }); }
      finally { applying = false; }
      prev = { nodes: store.getState().nodes, edges: store.getState().edges };
    };
    nodesOf(this.doc).observeDeep(onNodes as never);
    edgesOf(this.doc).observeDeep(onEdges as never);
    const onMeta = () => this.emit();
    metaOf(this.doc).observe(onMeta);
    this.unbind = () => { unsubscribe(); nodesOf(this.doc).unobserveDeep(onNodes as never); edgesOf(this.doc).unobserveDeep(onEdges as never); metaOf(this.doc).unobserve(onMeta); };
    return this.unbind;
  }

  get name() { const n = metaOf(this.doc).get('name'); return typeof n === 'string' ? n : ''; }
  setName(name: string) { if (this.writable && name !== this.name) this.doc.transact(() => metaOf(this.doc).set('name', name), LOCAL); }
  board(): Board { return readBoard(this.doc); }

  // ── Live relay and presence ────────────────────────────────────────────────────────────────────────

  /** Connects to the live room when there is one for this board; quietly does nothing otherwise. */
  async connect() {
    this.wantLive = true;
    if (this.closed || this.ws || !this.transport.ticket || (typeof document !== 'undefined' && document.hidden)) return;
    this.live = 'connecting'; this.emit();
    let ticket: Ticket | null = null;
    try { ticket = await this.transport.ticket(); } catch (e) { if ((e as { status?: number }).status === 404) { this.hooks.onLost?.(); this.live = 'off'; this.emit(); return; } }
    if (!ticket?.url || !ticket.token) { this.live = 'off'; this.emit(); if (ticket === null) this.reconnectLater(); return; }
    if (this.closed || !this.wantLive) return;
    const ws = new WebSocket(`${ticket.url}?token=${encodeURIComponent(ticket.token)}`);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onopen = () => {
      this.wsRetry = 0;
      this.live = 'on'; this.emit();
      // Ask the others for anything we lack, and tell them we're here.
      const e = encoding.createEncoder();
      encoding.writeVarUint(e, MSG_SYNC);
      syncProtocol.writeSyncStep1(e, this.doc);
      ws.send(encoding.toUint8Array(e));
      this.sendPresence();
    };
    ws.onmessage = (ev) => this.receive(new Uint8Array(ev.data as ArrayBuffer));
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.live = 'off';
      // Everyone else's cursor goes with the connection.
      awarenessProtocol.removeAwarenessStates(this.awareness, [...this.awareness.getStates().keys()].filter((c) => c !== this.doc.clientID), FROM_LIVE);
      this.emit();
      if (this.wantLive && !this.closed) this.reconnectLater(ev.code === 4401 ? 0 : undefined);
    };
  }

  private reconnectLater(delay = Math.min(30_000, 1000 * 2 ** this.wsRetry++) * (0.75 + Math.random() / 2)) {
    clearTimeout(this.wsTimer);
    this.wsTimer = setTimeout(() => void this.connect(), delay);
  }

  /** Closes the live connection (the board keeps saving through the API). */
  disconnect() {
    this.wantLive = false;
    clearTimeout(this.wsTimer);
    const ws = this.ws;
    this.ws = null;
    if (ws) { ws.onclose = null; ws.close(1000); }
    this.live = 'off';
    awarenessProtocol.removeAwarenessStates(this.awareness, [...this.awareness.getStates().keys()].filter((c) => c !== this.doc.clientID), FROM_LIVE);
    this.emit();
  }

  /** Hidden tabs leave the room after a while, so an idle board costs nothing; coming back reconnects. */
  visibility(hidden: boolean) {
    clearTimeout(this.hiddenTimer);
    if (hidden) this.hiddenTimer = setTimeout(() => { const want = this.wantLive; this.disconnect(); this.wantLive = want; }, HIDDEN_DISCONNECT);
    else if (this.wantLive && !this.ws) void this.connect();
  }

  private receive(data: Uint8Array) {
    try {
      const d = decoding.createDecoder(data);
      const type = decoding.readVarUint(d);
      if (type === MSG_SYNC) {
        const e = encoding.createEncoder();
        encoding.writeVarUint(e, MSG_SYNC);
        syncProtocol.readSyncMessage(d, e, this.doc, FROM_LIVE);
        // Answer requests for what we have (viewers' answers would be dropped by the relay anyway).
        if (encoding.length(e) > 1 && this.writable) this.sendLive(encoding.toUint8Array(e));
      } else if (type === MSG_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(d), FROM_LIVE);
      } else if (type === MSG_PULL) void this.pull();
    } catch (e) { console.error('live: bad message', e); }
  }

  private sendLive(data: Uint8Array) { if (this.ws?.readyState === WebSocket.OPEN && data.length <= MAX_MESSAGE) this.ws.send(data); }

  /** Local changes go out in small batches (a drag is many tiny changes). */
  private toLive(update: Uint8Array) {
    if (!this.ws || !this.writable) return;
    this.outbox.push(update);
    if (this.outTimer) return;
    this.outTimer = setTimeout(() => {
      this.outTimer = undefined;
      const merged = Y.mergeUpdates(this.outbox.splice(0));
      const e = encoding.createEncoder();
      encoding.writeVarUint(e, MSG_SYNC);
      syncProtocol.writeUpdate(e, merged);
      this.sendLive(encoding.toUint8Array(e)); // too big: travels through the API, and the others are told to pull
    }, LIVE_FLUSH);
  }

  /** Updates what others see of us: cursor and selection. (Cards being dragged move for them through the document.) */
  setPresence(p: Presence) {
    this.awareness.setLocalState({ ...(this.awareness.getLocalState() ?? {}), ...p });
  }
  private sendPresenceSoon() {
    if (this.presenceTimer || this.ws?.readyState !== WebSocket.OPEN) return;
    this.presenceTimer = setTimeout(() => { this.presenceTimer = undefined; this.sendPresence(); }, CURSOR_FLUSH);
  }
  private sendPresence() {
    // Others ignore a state with clock 0 (a fresh session's), so make sure ours has moved past it.
    if (!this.awareness.getLocalState() || !this.awareness.meta.get(this.doc.clientID)?.clock) this.awareness.setLocalState({ ...(this.awareness.getLocalState() ?? {}) });
    const e = encoding.createEncoder();
    encoding.writeVarUint(e, MSG_AWARENESS);
    encoding.writeVarUint8Array(e, awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID]));
    this.sendLive(encoding.toUint8Array(e));
  }
  /** Everyone else on the board right now, one entry per open tab. */
  peers(): Peer[] {
    const out: Peer[] = [];
    this.awareness.getStates().forEach((s, client) => { if (client !== this.doc.clientID && s?.user) out.push({ ...(s as Presence), client, user: s.user }); });
    return out;
  }

  /** Saves what's left and lets go of everything. */
  async close() {
    this.closed = true;
    this.unbind?.();
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], 'local');
    if (this.ws?.readyState === WebSocket.OPEN) this.sendPresence();
    this.disconnect();
    clearTimeout(this.hiddenTimer); clearTimeout(this.outTimer); clearTimeout(this.presenceTimer);
    this.closed = false; await this.flush().catch(() => {}); this.closed = true;
    clearTimeout(this.timer);
    this.awareness.destroy();
    this.undo.destroy();
  }
}

function pullMessage() {
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, MSG_PULL);
  return encoding.toUint8Array(e);
}
