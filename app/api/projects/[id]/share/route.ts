import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { db, withUser } from '@/lib/server';

type Ctx = { params: Promise<{ id: string }> };
const owns = async (id: string, owner: string) => (await (await db()).query('SELECT 1 FROM projects WHERE id = $1 AND owner = $2', [id, owner])).rowCount;

// Making a project public always issues a fresh, unguessable code; going private deletes it.
export const POST = (_req: Request, { params }: Ctx) => withUser(async (user) => {
  const { id } = await params;
  if (!(await owns(id, user.id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const code = randomBytes(12).toString('base64url');
  const pool = await db();
  await pool.query('DELETE FROM shares WHERE project_id = $1', [id]);
  await pool.query('INSERT INTO shares (code, project_id, owner) VALUES ($1, $2, $3)', [code, id, user.id]);
  return NextResponse.json({ code });
});

export const DELETE = (_req: Request, { params }: Ctx) => withUser(async (user) => {
  await (await db()).query('DELETE FROM shares WHERE project_id = $1 AND owner = $2', [(await params).id, user.id]);
  return NextResponse.json({ ok: true });
});
