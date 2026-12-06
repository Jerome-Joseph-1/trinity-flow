import NextAuth from 'next-auth';
import { cookies } from 'next/headers';
import Google from 'next-auth/providers/google';

// Reads AUTH_SECRET, AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET from the environment.
export const { handlers, auth, signIn, signOut } = NextAuth({ providers: [Google], trustHost: true });

export type User = { id: string; name: string; email: string; image?: string | null; local?: boolean };

/** Single-user mode: a self-hosted copy without Google sign-in keys skips sign-in entirely, and everyone who can
 * reach it uses one built-in account. Needs SELF_HOSTED=true too, so a hosted deployment with a missing key never
 * opens up; run it only on a private network or behind your own access control. */
export const singleUser = process.env.SELF_HOSTED === 'true' && !process.env.AUTH_GOOGLE_ID;

/** What the browser gets to know about the signed-in user. */
export const forClient = (u: User | null) => u && { name: u.name, email: u.email, image: u.image, local: u.local };

// The dev bypass only exists outside production builds. `next build`/`next start` and Vercel
// always run with NODE_ENV=production, so setting AUTH_DEV_BYPASS there has no effect.
const devBypass = process.env.NODE_ENV !== 'production' && process.env.AUTH_DEV_BYPASS === 'true';

export async function currentUser(): Promise<User | null> {
  if (devBypass) {
    // Tests that need several people (invites, live editing) pick who they are with a `dev-user` cookie.
    const as = (await cookies()).get('dev-user')?.value?.trim().toLowerCase();
    if (as === 'signed-out') return null;
    if (as && /^[^\s@]+@[^\s@]+$/.test(as)) return { id: as, name: as.split('@')[0], email: as };
    return { id: 'dev@localhost', name: 'Local developer', email: 'dev@localhost' };
  }
  if (singleUser) return { id: 'owner@localhost', name: process.env.SINGLE_USER_NAME || 'Owner', email: 'owner@localhost', local: true };
  const session = await auth();
  const email = session?.user?.email;
  return email ? { id: email, name: session.user?.name ?? email, email, image: session.user?.image } : null;
}
