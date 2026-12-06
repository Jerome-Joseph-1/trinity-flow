import { NextResponse } from 'next/server';
import { access, putBoard } from '@/lib/boards';
import { db, markOrphans, tx, withUser } from '@/lib/server';

type Ctx = { params: Promise<{ id: string }> };

// The board as JSON (the snapshot kept in step with its document), with the reader's role.
export const GET = (_req: Request, { params }: Ctx) => withUser(async (user) => {
  const { id } = await params;
  const pool = await db();
  const a = await access(pool, id, user);
  if (!a) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { rows } = await pool.query('SELECT p.data, s.code FROM projects p LEFT JOIN shares s ON s.project_id = p.id WHERE p.id = $1', [id]);
  const { shared: _, ...data } = rows[0].data;
  return NextResponse.json({ ...data, role: a.role, ...(a.role === 'owner' ? { shared: rows[0].code ?? undefined } : { owner: a.owner }) });
});

export const PUT = async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const body = await req.text();
  return withUser((user) => putBoard(user, id, body));
};

export const DELETE = (_req: Request, { params }: Ctx) => withUser(async (user) => {
  const { id } = await params;
  await tx(async (c) => {
    const keys = (await c.query('DELETE FROM image_refs r USING projects p WHERE r.project_id = p.id AND p.id = $1 AND p.owner = $2 RETURNING r.key', [id, user.id])).rows.map((r) => r.key);
    await c.query('DELETE FROM shares WHERE project_id = $1 AND owner = $2', [id, user.id]);
    await c.query('DELETE FROM projects WHERE id = $1 AND owner = $2', [id, user.id]); // its members go with it
    await markOrphans(c, keys); // their images are removed by the nightly cleanup a day later
  });
  return NextResponse.json({ ok: true });
});
