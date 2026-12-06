import { createServer, type IncomingMessage } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { CLOSE_INVALID, CLOSE_REVOKED, goodbye, relay, validRoom, type Peer } from './protocol';
import { sameSecret, verifyToken } from './token';

/**
 * Node entry point, for self-hosting (the `live` service in docker-compose.yml). Same endpoints and the same
 * rules as the Cloudflare worker; rooms are kept in memory in this one process.
 */
export function startLiveServer({ port, secret, host = '0.0.0.0' }: { port: number; secret: string; host?: string }) {
  const rooms = new Map<string, Map<WebSocket, Peer>>();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
  const route = (req: IncomingMessage) => {
    const url = new URL(req.url ?? '/', 'http://relay');
    const m = url.pathname.match(/^\/rooms\/([^/]+)(\/kick)?$/);
    return m && validRoom(m[1]) ? { room: m[1], kick: !!m[2], token: url.searchParams.get('token') } : null;
  };
  const send = (to: Iterable<WebSocket>, data: Uint8Array) => { for (const w of to) if (w.readyState === w.OPEN) w.send(data); };

  const server = createServer(async (req, res) => {
    const r = route(req);
    if (req.url === '/health') return void res.end('ok');
    if (!r?.kick || req.method !== 'POST') { res.statusCode = 404; return void res.end('Not found'); }
    if (!sameSecret(req.headers.authorization?.replace(/^Bearer /, '') ?? null, secret)) { res.statusCode = 403; return void res.end('Forbidden'); }
    let body = '';
    for await (const chunk of req) { body += chunk; if (body.length > 4096) break; }
    const email = (() => { try { return JSON.parse(body || '{}').email as string | undefined; } catch { return undefined; } })();
    for (const [ws, peer] of rooms.get(r.room) ?? []) if (!email || peer.claims.e === email) ws.close(CLOSE_REVOKED, 'Access changed');
    res.end('ok');
  });

  server.on('upgrade', async (req, socket, head) => {
    const r = route(req);
    const claims = r && !r.kick ? await verifyToken(secret, r.token, r.room) : null;
    if (!r || !claims) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const room = rooms.get(r.room) ?? new Map<WebSocket, Peer>();
      rooms.set(r.room, room);
      const peer: Peer = { claims, clients: {} };
      room.set(ws, peer);
      ws.on('message', (data, isBinary) => {
        if (!isBinary) return ws.close(CLOSE_INVALID, 'Binary messages only');
        const bytes = new Uint8Array(Array.isArray(data) ? Buffer.concat(data) : data);
        const others = [...room.keys()].filter((w) => w !== ws);
        const out = relay(peer, bytes, (id) => others.some((o) => String(id) in room.get(o)!.clients));
        if (out) send(others, out);
      });
      ws.on('close', () => {
        room.delete(ws);
        const bye = goodbye(peer);
        if (bye) send(room.keys(), bye);
        if (!room.size) rooms.delete(r.room);
      });
      ws.on('error', () => ws.close());
    });
  });

  return new Promise<{ port: number; close: () => Promise<void> }>((resolve) => server.listen(port, host, () => {
    const addr = server.address();
    resolve({
      port: typeof addr === 'object' && addr ? addr.port : port,
      close: () => new Promise<void>((done) => { for (const room of rooms.values()) for (const ws of room.keys()) ws.terminate(); wss.close(); server.close(() => done()); }),
    });
  }));
}
