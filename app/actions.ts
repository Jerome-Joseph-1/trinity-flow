'use server';
import { signIn, signOut } from '@/auth';

export async function signInWithGoogle() { await signIn('google', { redirectTo: '/app' }); }
export async function signOutUser() { await signOut({ redirectTo: '/app' }); }
export async function signInForCheckout(form: FormData) {
  const plan = form.get('plan') === 'yearly' ? 'yearly' : 'monthly';
  await signIn('google', { redirectTo: `/api/billing/checkout?plan=${plan}` });
}
