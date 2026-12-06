import { NextResponse } from 'next/server';
import { MemberError, invite, listMembers, removeMember, setRole } from '@/lib/members';
import { withUser } from '@/lib/server';

type Ctx = { params: Promise<{ id: string }> };
const origin = (req: Request) => process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
const run = (fn: () => Promise<unknown>) => fn().then((r) => NextResponse.json(r), (e) => {
  if (e instanceof MemberError) return NextResponse.json({ error: e.message }, { status: e.status });
  throw e;
});
const body = async (req: Request) => (await req.json().catch(() => ({}))) as { people?: { email: string; role: 'editor' | 'viewer' }[]; email?: string; role?: string };

// The people a board is shared with. Everyone on the board may list them; only the owner may change them.
export const GET = (_req: Request, { params }: Ctx) => withUser(async (user) => run(async () => listMembers((await params).id, user)));
export const POST = (req: Request, { params }: Ctx) => withUser(async (user) => run(async () => invite((await params).id, user, (await body(req)).people ?? [], origin(req))));
export const PATCH = (req: Request, { params }: Ctx) => withUser(async (user) => run(async () => { const b = await body(req); return setRole((await params).id, user, String(b.email ?? ''), b.role); }));
export const DELETE = (req: Request, { params }: Ctx) => withUser(async (user) => run(async () => removeMember((await params).id, user, String((await body(req)).email ?? ''))));
