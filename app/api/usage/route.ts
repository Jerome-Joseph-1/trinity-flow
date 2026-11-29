import { NextResponse } from 'next/server';
import { billingEnabled, planFor } from '@/lib/billing';
import { UNLIMITED, usage, withUser } from '@/lib/server';

export const GET = () => withUser(async (user) => {
  const [used, plan] = await Promise.all([usage(user.id), planFor(user.id)]);
  return NextResponse.json({ used, ...plan, billing: billingEnabled(), unlimited: UNLIMITED });
});
