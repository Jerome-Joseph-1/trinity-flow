import { NextRequest, NextResponse } from 'next/server';
import { CustomerPortal } from '@polar-sh/nextjs';
import { currentUser } from '@/auth';
import { billingEnabled, polarEnvironment } from '@/lib/billing';
import { db } from '@/lib/server';
import { SITE } from '@/lib/plans';

// Polar's customer portal: change plan, update card, see invoices, cancel.
export async function GET(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL('/pricing', req.url));
  const customer = billingEnabled() && (await (await db()).query('SELECT customer_id FROM subscriptions WHERE owner = $1 ORDER BY modified_at DESC NULLS LAST LIMIT 1', [user.id])).rows[0]?.customer_id;
  if (!customer) return NextResponse.redirect(new URL('/pricing', req.url));
  return CustomerPortal({ accessToken: process.env.POLAR_ACCESS_TOKEN!, environment: polarEnvironment, returnUrl: `${SITE.url}/app/settings`, getCustomerId: async () => customer })(req);
}
