import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@/auth';
import { billingEnabled, syncSubscription } from '@/lib/billing';

// Dodo sends people here after checkout, whether the payment worked or not, with ?subscription_id=…&status=….
// The query can be edited by anyone, so Dodo is asked what happened. This also turns Pro on without waiting for the webhook.
export async function GET(req: NextRequest) {
  const to = (billing: string) => NextResponse.redirect(new URL(`/app/settings?billing=${billing}`, req.url));
  const user = await currentUser();
  if (!user || !billingEnabled()) return NextResponse.redirect(new URL('/app/settings', req.url));
  const id = req.nextUrl.searchParams.get('subscription_id');
  // Only picks the wording while Dodo itself hasn't settled the payment; it never grants anything.
  const unsettled = req.nextUrl.searchParams.get('status') === 'failed' ? 'failed' : 'pending';
  if (!id || !/^[\w-]{1,100}$/.test(id)) return to(unsettled);
  try {
    const { status, owner } = await syncSubscription(id);
    if (owner !== user.id) return to('pending'); // says nothing about someone else's subscription
    return to(status === 'active' ? 'success' : status === 'pending' ? unsettled : 'failed');
  } catch (e) { console.error(e); return to(unsettled); } // the webhook will settle it
}
