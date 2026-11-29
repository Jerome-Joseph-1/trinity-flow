import { NextResponse } from 'next/server';
import { planFor } from '@/lib/billing';
import { TEXT_ALLOWANCE, db, storageFull, usage, withUser } from '@/lib/server';

export const GET = () => withUser(async (user) => {
  const { rows } = await (await db()).query('SELECT data FROM desks WHERE owner = $1', [user.id]);
  return NextResponse.json(rows[0]?.data ?? null);
});

export const PUT = (req: Request) => withUser(async (user) => {
  const desk = await req.json();
  if (JSON.stringify(desk).length > 300 * 1024) return NextResponse.json({ error: 'Desk logo is too large.' }, { status: 413 });
  const { limit } = await planFor(user.id);
  if ((await usage(user.id)) > limit + TEXT_ALLOWANCE) return storageFull();
  await (await db()).query('INSERT INTO desks (owner, data) VALUES ($1, $2) ON CONFLICT (owner) DO UPDATE SET data = excluded.data', [user.id, desk]);
  return NextResponse.json({ ok: true });
});
