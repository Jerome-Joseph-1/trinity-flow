import { NextRequest, NextResponse } from 'next/server';
import { Checkout } from '@polar-sh/nextjs';
import { currentUser } from '@/auth';
import { billingEnabled, planFor, polarEnvironment } from '@/lib/billing';
import { SITE } from '@/lib/plans';

// /api/billing/checkout?plan=monthly|yearly → Polar's hosted checkout, tied to this account's id.
export async function GET(req: NextRequest) {
  const plan = req.nextUrl.searchParams.get('plan') === 'yearly' ? 'yearly' : 'monthly';
  if (!billingEnabled()) return NextResponse.redirect(new URL('/pricing?billing=unavailable', req.url));
  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL(`/pricing?signin=${plan}`, req.url));
  if ((await planFor(user.id)).source === 'subscription') return NextResponse.redirect(new URL('/api/billing/portal', req.url));
  const url = new URL(req.url);
  url.search = new URLSearchParams({
    products: plan === 'yearly' ? process.env.POLAR_PRODUCT_YEARLY! : process.env.POLAR_PRODUCT_MONTHLY!,
    external_customer_id: user.id, customer_email: user.email, customer_name: user.name,
  }).toString();
  return Checkout({
    accessToken: process.env.POLAR_ACCESS_TOKEN!, environment: polarEnvironment,
    successUrl: `${SITE.url}/app/settings?upgraded=1`, returnUrl: `${SITE.url}/pricing`,
  })(new NextRequest(url));
}
