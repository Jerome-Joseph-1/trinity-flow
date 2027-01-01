import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@/auth';
import { billingEnabled, portalLink } from '@/lib/billing';
import { SITE } from '@/lib/plans';

// Dodo's customer portal: change plan, update card, see invoices, cancel.
export async function GET(req: NextRequest) {
  const user = await currentUser();
  if (!user || !billingEnabled()) return NextResponse.redirect(new URL('/pricing', req.url));
  try {
    return NextResponse.redirect(await portalLink(user.id, `${SITE.url}/app/settings`) ?? new URL('/pricing', req.url));
  } catch (e) { console.error(e); return NextResponse.redirect(new URL('/app/settings?billing=error', req.url)); }
}
