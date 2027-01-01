'use client';
import { useEffect, useState } from 'react';
import { signInForCheckout } from '../actions';
import { Spinner, SubmitButton } from '../ui';

/** Checkout is a navigation; show a spinner while the checkout page loads. */
export function PlanButton({ plan, label, available, secondary }: { plan: 'monthly' | 'yearly'; label: string; available: boolean; secondary?: boolean }) {
  const [busy, setBusy] = useState(false);
  if (!available) return <span className="btn pri soon" aria-disabled="true">Coming soon</span>;
  return <a className={`btn ${secondary ? 'sec' : 'pri'}`} href={`/api/billing/checkout?plan=${plan}`} aria-busy={busy} onClick={() => setBusy(true)}>{busy && <Spinner />}{label}</a>;
}

/** Shown when the checkout route sent someone back because they need to sign in, or billing isn't set up yet. */
export function CheckoutNotice() {
  const [state, setState] = useState<{ plan?: string; unavailable?: boolean; error?: boolean }>({});
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    setState({ plan: q.get('signin') ?? undefined, unavailable: q.get('billing') === 'unavailable', error: q.get('billing') === 'error' });
  }, []);
  if (state.unavailable) return <div className="banner warn" role="status">Subscriptions aren’t open yet. Everything is free in the meantime.</div>;
  if (state.error) return <div className="banner error" role="alert">Checkout couldn’t be opened and you haven’t been charged. Please try again in a few minutes.</div>;
  if (!state.plan) return null;
  return (
    <form action={signInForCheckout} className="banner" role="status">
      <input type="hidden" name="plan" value={state.plan} />
      <span>Sign in first so your storage is linked to your account. You’ll go straight to checkout after.</span>
      <SubmitButton className="btn pri sm push">Sign in with Google</SubmitButton>
    </form>
  );
}
