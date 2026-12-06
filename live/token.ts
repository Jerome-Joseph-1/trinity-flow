/**
 * Short-lived tickets for the live relay, signed with a secret the app and the relay share (LIVE_SECRET).
 * Web Crypto only, so the same code runs in Next.js, Cloudflare Workers and Node.
 */
export type Claims = { p: string; e: string; n: string; r: 'owner' | 'editor' | 'viewer'; x: number };

const enc = new TextEncoder();
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const key = (secret: string) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function signToken(secret: string, claims: Omit<Claims, 'x'>, ttlSeconds = 300) {
  const body = b64(enc.encode(JSON.stringify({ ...claims, x: Math.floor(Date.now() / 1000) + ttlSeconds })));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body)));
  return `${body}.${b64(sig)}`;
}

/** The claims of a valid, unexpired ticket for this board, or null. */
export async function verifyToken(secret: string, token: string | null, project: string): Promise<Claims | null> {
  if (!secret || !token || token.length > 2048) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await key(secret), unb64(sig) as BufferSource, enc.encode(body)))) return null;
    const c = JSON.parse(new TextDecoder().decode(unb64(body))) as Claims;
    if (c.p !== project || typeof c.e !== 'string' || !['owner', 'editor', 'viewer'].includes(c.r) || !(c.x > Date.now() / 1000)) return null;
    return c;
  } catch { return null; }
}

/** Constant-time comparison for the shared secret on the relay's own endpoints. */
export function sameSecret(a: string | null, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
