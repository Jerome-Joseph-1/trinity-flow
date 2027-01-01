import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@/auth';
import { billingEnabled, chargeable, productFor } from '@/lib/billing';
import { createCheckout } from '@/lib/dodo';
import { SITE } from '@/lib/plans';
import { touchAccount } from '@/lib/server';

// /api/billing/checkout?plan=monthly|yearly → Dodo's hosted checkout, tied to this account by its email.
export async function GET(req: NextRequest) {
  const plan = req.nextUrl.searchParams.get('plan') === 'yearly' ? 'yearly' : 'monthly';
  if (!billingEnabled()) return NextResponse.redirect(new URL('/pricing?billing=unavailable', req.url));
  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL(`/pricing?signin=${plan}`, req.url));
  try {
    await touchAccount(user); // someone who signs in straight to checkout has no account row yet, and the payment links to it
    // Includes a failed or paused subscription: fixing the card would bring it back, and they'd pay for two.
    if ((await chargeable(user.id)).length) return NextResponse.redirect(new URL('/api/billing/portal', req.url));
    return NextResponse.redirect(await createCheckout({
      product: productFor(plan), email: user.email, name: user.name,
      returnUrl: `${SITE.url}/api/billing/return`, cancelUrl: `${SITE.url}/pricing`,
    }));
  } catch (e) { console.error(e); return NextResponse.redirect(new URL('/pricing?billing=error', req.url)); }
}
