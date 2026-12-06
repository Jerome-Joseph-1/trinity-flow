import { NextResponse } from 'next/server';
import { MemberError, resetLink } from '@/lib/members';
import { withUser } from '@/lib/server';

type Ctx = { params: Promise<{ id: string }> };

// A new invite link for the board; the old one stops working.
export const POST = (_req: Request, { params }: Ctx) => withUser(async (user) => resetLink((await params).id, user).then((r) => NextResponse.json(r), (e) => {
  if (e instanceof MemberError) return NextResponse.json({ error: e.message }, { status: e.status });
  throw e;
}));
