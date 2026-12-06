import { signToken } from '@/live/token';
import type { Role } from './boards';

/**
 * The app's side of the live relay. LIVE_URL is where browsers connect (wss://… for Cloudflare, or the
 * self-hosted `live` service); LIVE_SECRET is shared with the relay. Without them boards still sync through
 * the API, just not instantly, and no one sees cursors.
 */
const config = () => {
  const url = process.env.LIVE_URL?.replace(/\/$/, ''), secret = process.env.LIVE_SECRET;
  return url && secret ? { url, secret, internal: (process.env.LIVE_INTERNAL_URL || url).replace(/^ws/, 'http').replace(/\/$/, '') } : null;
};
export const liveEnabled = () => !!config();

/** A ticket to join a board's room, good for five minutes (only for connecting; access changes close the connection). */
export async function liveTicket(project: string, user: { email: string; name: string }, role: Role) {
  const c = config();
  return c ? { url: `${c.url}/rooms/${project}`, token: await signToken(c.secret, { p: project, e: user.email.trim().toLowerCase(), n: user.name, r: role }) } : null;
}

/** Closes someone's live connections to a board after their access changed (all of them when email is omitted). */
export async function revokeLive(project: string, email?: string) {
  const c = config();
  if (!c) return;
  await fetch(`${c.internal}/rooms/${project}/kick`, {
    method: 'POST', headers: { Authorization: `Bearer ${c.secret}`, 'Content-Type': 'application/json' }, body: JSON.stringify(email ? { email } : {}),
    signal: AbortSignal.timeout(3000),
  }).catch((e) => console.error('live: kick failed', e));
}
