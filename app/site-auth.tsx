'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { signInWithGoogle } from './actions';

// The public pages are static, so whether the visitor is signed in is checked in the browser.
// Until it's known nothing is shown, so a signed-in visitor never sees "Sign in" flash.
function useSignedIn() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    fetch('/api/auth/session').then((r) => (r.ok ? r.json() : null)).then((s) => setSignedIn(!!s?.user)).catch(() => setSignedIn(false));
  }, []);
  return signedIn;
}

export function HeaderSignIn() {
  const signedIn = useSignedIn();
  if (signedIn !== false) return null;
  return <form action={signInWithGoogle}><button type="submit" className="site-signin">Sign in</button></form>;
}

/** "Sign in" for visitors, "Open your boards" once signed in. */
export function AccountAction() {
  const signedIn = useSignedIn();
  if (signedIn) return <Link href="/app" className="btn sec sm">Open your boards</Link>;
  return <form action={signInWithGoogle}><button type="submit" className="btn sec sm" disabled={signedIn === null}>Sign in</button></form>;
}
