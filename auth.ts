import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';

// Reads AUTH_SECRET, AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET from the environment.
export const { handlers, auth, signIn, signOut } = NextAuth({ providers: [Google], trustHost: true });

export type User = { id: string; name: string; email: string; image?: string | null };

// The dev bypass only exists outside production builds. `next build`/`next start` and Vercel
// always run with NODE_ENV=production, so setting AUTH_DEV_BYPASS there has no effect.
const devBypass = process.env.NODE_ENV !== 'production' && process.env.AUTH_DEV_BYPASS === 'true';

export async function currentUser(): Promise<User | null> {
  if (devBypass) return { id: 'dev@localhost', name: 'Local developer', email: 'dev@localhost' };
  const session = await auth();
  const email = session?.user?.email;
  return email ? { id: email, name: session.user?.name ?? email, email, image: session.user?.image } : null;
}
