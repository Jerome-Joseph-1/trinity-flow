import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import type { Claims } from './token';

/**
 * The live relay. It holds no board: it passes Yjs sync and awareness messages (the y-protocols format)
 * between the people on a board, and enforces who may say what:
 *   - viewers may ask for the board (sync step 1) but their edits are dropped
 *   - presence (cursor, selection) always carries the name and address from the signed ticket, never what a client claims
 *   - a client id belongs to the first connection that used it
 * Boards are loaded and saved by each client through the app's API, which checks everything again.
 * Both entry points (Cloudflare Durable Object, Node) call these functions and differ only in transport.
 */
export const MSG_SYNC = 0, MSG_AWARENESS = 1, MSG_PULL = 9;
export const SYNC_STEP1 = 0, SYNC_STEP2 = 1, SYNC_UPDATE = 2;
export const MAX_MESSAGE = 1024 * 1024 - 1024; // Cloudflare's limit is 1 MiB; bigger changes travel through the API instead

/** What the relay remembers about a connection: who it is, and the presence ids (with their clocks) it has used. */
export type Peer = { claims: Claims; clients: Record<string, number> };

export const COLORS = ['#2E5BD8', '#2F8A55', '#B7791F', '#CC4436', '#7652D6', '#0E7C86', '#C2417A', '#5A6B1F'];
/** The colour someone gets on every board and in every browser. */
export function colorFor(email: string) {
  let h = 2166136261;
  for (let i = 0; i < email.length; i++) h = Math.imul(h ^ email.charCodeAt(i), 16777619);
  return COLORS[(h >>> 0) % COLORS.length];
}
export const userOf = (c: Claims) => ({ email: c.e, name: c.n || c.e, color: colorFor(c.e), role: c.r });

/**
 * Decides what to pass on for one incoming message: the bytes to send to everyone else in the room, or null
 * to drop it. `taken` says whether another connection already uses a presence id.
 */
export function relay(peer: Peer, data: Uint8Array, taken: (client: number) => boolean): Uint8Array | null {
  if (data.length > MAX_MESSAGE) return null;
  try {
    const d = decoding.createDecoder(data);
    const type = decoding.readVarUint(d);
    if (type === MSG_SYNC) {
      const step = decoding.readVarUint(d);
      decoding.readVarUint8Array(d); // must be well formed
      if (step === SYNC_STEP1) return data;
      if ((step === SYNC_STEP2 || step === SYNC_UPDATE) && peer.claims.r !== 'viewer') return data;
      return null;
    }
    if (type === MSG_AWARENESS) return awareness(peer, decoding.readVarUint8Array(d), taken);
    if (type === MSG_PULL) return peer.claims.r !== 'viewer' ? data : null;
    return null;
  } catch { return null; }
}

function awareness(peer: Peer, update: Uint8Array, taken: (client: number) => boolean) {
  const d = decoding.createDecoder(update);
  const n = decoding.readVarUint(d);
  if (n > 16) return null;
  const out: [number, number, string][] = [];
  for (let i = 0; i < n; i++) {
    const client = decoding.readVarUint(d), clock = decoding.readVarUint(d), json = decoding.readVarString(d);
    if (!(String(client) in peer.clients) && taken(client)) continue;
    let state = JSON.parse(json);
    if (state !== null) state = { ...(typeof state === 'object' && !Array.isArray(state) ? state : {}), user: userOf(peer.claims) };
    peer.clients[String(client)] = clock;
    out.push([client, clock, JSON.stringify(state)]);
  }
  return out.length ? awarenessMessage(out) : null;
}

function awarenessMessage(entries: [number, number, string][]) {
  const u = encoding.createEncoder();
  encoding.writeVarUint(u, entries.length);
  for (const [client, clock, json] of entries) { encoding.writeVarUint(u, client); encoding.writeVarUint(u, clock); encoding.writeVarString(u, json); }
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, MSG_AWARENESS);
  encoding.writeVarUint8Array(e, encoding.toUint8Array(u));
  return encoding.toUint8Array(e);
}

/** Tells the others that someone left, so their cursor disappears at once instead of after a timeout. */
export function goodbye(peer: Peer): Uint8Array | null {
  const ids = Object.entries(peer.clients);
  return ids.length ? awarenessMessage(ids.map(([c, clock]) => [Number(c), clock + 1, 'null'])) : null;
}

/** Room names are board ids; anything else is refused before a room is created. */
export const validRoom = (id: string) => /^[\w-]{1,64}$/.test(id);
export const CLOSE_REVOKED = 4401, CLOSE_INVALID = 4400;
