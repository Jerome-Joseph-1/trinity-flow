import { NextResponse } from 'next/server';
import { access } from '@/lib/boards';
import { liveTicket } from '@/lib/live-auth';
import { db, withUser } from '@/lib/server';

type Ctx = { params: Promise<{ id: string }> };

// A ticket for the board's live room, for anyone who may open the board. { url: null } when no relay is configured or nobody else is on the board.
export const GET = (_req: Request, { params }: Ctx) => withUser(async (user) => {
  const { id } = await params;
  const a = await access(await db(), id, user);
  if (!a) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  // A board nobody else is on needs no room: the owner connects once they invite someone.
  const shared = a.role !== 'owner' || (await (await db()).query('SELECT 1 FROM project_members WHERE project_id = $1 LIMIT 1', [id])).rowCount;
  const ticket = shared ? await liveTicket(id, user, a.role) : null;
  return NextResponse.json(ticket ?? { url: null }, { headers: { 'Cache-Control': 'no-store' } });
});
