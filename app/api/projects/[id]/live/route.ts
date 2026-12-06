import { NextResponse } from 'next/server';
import { access } from '@/lib/boards';
import { liveTicket } from '@/lib/live-auth';
import { db, withUser } from '@/lib/server';

type Ctx = { params: Promise<{ id: string }> };

// A ticket for the board's live room, for anyone who may open the board. { url: null } when no relay is configured.
export const GET = (_req: Request, { params }: Ctx) => withUser(async (user) => {
  const { id } = await params;
  const a = await access(await db(), id, user);
  if (!a) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const ticket = await liveTicket(id, user, a.role);
  return NextResponse.json(ticket ?? { url: null }, { headers: { 'Cache-Control': 'no-store' } });
});
