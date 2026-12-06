'use server';
import { signIn, signOut } from '@/auth';

export async function signInWithGoogle() { await signIn('google', { redirectTo: '/app' }); }
export async function signOutUser() { await signOut({ redirectTo: '/app' }); }
export async function signInForCheckout(form: FormData) {
  const plan = form.get('plan') === 'yearly' ? 'yearly' : 'monthly';
  await signIn('google', { redirectTo: `/api/billing/checkout?plan=${plan}` });
}

/** Signs in (or switches account) and comes back to the invite link. */
export async function signInForInvite(form: FormData) {
  const code = String(form.get('code') ?? '').replace(/[^\w-]/g, '');
  await signIn('google', { redirectTo: `/app/invite/${code}` });
}
export async function switchAccountForInvite(form: FormData) {
  const code = String(form.get('code') ?? '').replace(/[^\w-]/g, '');
  await signOut({ redirectTo: `/app/invite/${code}` });
}
