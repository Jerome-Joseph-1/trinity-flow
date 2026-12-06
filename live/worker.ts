import { DurableObject } from 'cloudflare:workers';
import { CLOSE_INVALID, CLOSE_REVOKED, goodbye, relay, validRoom, type Peer } from './protocol';
import { sameSecret, verifyToken } from './token';

/**
 * Cloudflare entry point: one Durable Object per board. Uses WebSocket hibernation, so a room costs nothing
 * while nobody is typing or moving. All the rules are in protocol.ts, shared with the Node server.
 *
 *   GET  /rooms/<board>?token=…   WebSocket, with a ticket from the app
 *   POST /rooms/<board>/kick      { email } (or {} for everyone), with Authorization: Bearer LIVE_SECRET
 */
type Env = { ROOMS: DurableObjectNamespace<BoardRoom>; LIVE_SECRET: string };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const m = new URL(req.url).pathname.match(/^\/rooms\/([^/]+)(\/kick)?$/);
    if (!m || !validRoom(m[1])) return new Response('Not found', { status: 404 });
    const room = env.ROOMS.get(env.ROOMS.idFromName(m[1]));
    if (m[2]) {
      if (req.method !== 'POST' || !sameSecret(req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? null, env.LIVE_SECRET)) return new Response('Forbidden', { status: 403 });
      return room.fetch(new Request('https://room/kick', { method: 'POST', body: await req.text() }));
    }
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const claims = await verifyToken(env.LIVE_SECRET, new URL(req.url).searchParams.get('token'), m[1]);
    if (!claims) return new Response('Forbidden', { status: 403 });
    return room.fetch(new Request('https://room/join', { headers: { Upgrade: 'websocket', 'X-Claims': JSON.stringify(claims) } }));
  },
};

export class BoardRoom extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    if (new URL(req.url).pathname === '/kick') {
      const { email } = await req.json<{ email?: string }>().catch(() => ({ email: undefined }));
      for (const ws of this.ctx.getWebSockets()) if (!email || this.peer(ws)?.claims.e === email) this.close(ws, CLOSE_REVOKED, 'Access changed');
      return new Response('ok');
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ claims: JSON.parse(req.headers.get('X-Claims')!), clients: {} } satisfies Peer);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const peer = this.peer(ws);
    if (!peer || typeof message === 'string') return this.close(ws, CLOSE_INVALID, 'Binary messages only');
    const others = this.ctx.getWebSockets().filter((w) => w !== ws);
    const out = relay(peer, new Uint8Array(message), (id) => others.some((o) => String(id) in (this.peer(o)?.clients ?? {})));
    ws.serializeAttachment(peer);
    if (out) this.broadcast(others, out);
  }

  webSocketClose(ws: WebSocket) { this.leave(ws); }
  webSocketError(ws: WebSocket) { this.leave(ws); }

  private leave(ws: WebSocket) {
    const peer = this.peer(ws);
    const bye = peer && goodbye(peer);
    if (bye) this.broadcast(this.ctx.getWebSockets().filter((w) => w !== ws), bye);
    this.close(ws, 1000, 'Bye');
  }

  private peer(ws: WebSocket) { try { return ws.deserializeAttachment() as Peer | null; } catch { return null; } }
  private broadcast(to: WebSocket[], data: Uint8Array) { for (const w of to) try { w.send(data); } catch { /* closing */ } }
  private close(ws: WebSocket, code: number, reason: string) { try { ws.close(code, reason); } catch { /* already closed */ } }
}
