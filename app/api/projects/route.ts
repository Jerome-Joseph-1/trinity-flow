import { NextResponse } from 'next/server';
import { previewOf } from '@/lib/preview';
import { cursor, db, pageSize, withUser } from '@/lib/server';

// Project summaries, newest first, a page at a time. `?examples=1` lists the example projects instead.
// Reads only small columns (never the document), served by the projects_list index.
export const GET = (req: Request) => withUser(async (user) => {
  const params = new URL(req.url).searchParams;
  const examples = params.get('examples') === '1';
  const limit = pageSize(req);
  const after = cursor.decode(params.get('cursor'));
  const { rows } = await (await db()).query(
    `SELECT p.id, p.name, p.example, p.cards, p.preview, p.updated_at::text AS ts, (extract(epoch FROM p.updated_at) * 1000)::bigint AS updated, s.code
     FROM projects p LEFT JOIN shares s ON s.project_id = p.id
     WHERE p.owner = $1 AND p.example = $2 AND ($3::timestamptz IS NULL OR (p.updated_at, p.id) < ($3::timestamptz, $4))
     ORDER BY p.updated_at DESC, p.id DESC LIMIT $5`,
    [user.id, examples, after?.[0] ?? null, after?.[1] ?? '', limit + 1]);
  const page = rows.slice(0, limit);
  // Projects whose preview is missing or from before v2 get a new one, once.
  const missing = page.filter((r) => !r.preview?.v);
  if (missing.length) {
    const docs = (await (await db()).query('SELECT id, data FROM projects WHERE id = ANY($1) AND owner = $2', [missing.map((r) => r.id), user.id])).rows;
    const fresh = docs.map((d) => ({ id: String(d.id), preview: previewOf(d.data.nodes ?? [], d.data.edges ?? []) }));
    // One statement for the whole page instead of one per project.
    await (await db()).query(
      'UPDATE projects p SET preview = v.preview FROM jsonb_to_recordset($1::jsonb) AS v(id text, preview jsonb) WHERE p.id::text = v.id AND p.owner = $2',
      [JSON.stringify(fresh), user.id]);
    for (const f of fresh) missing.find((r) => String(r.id) === f.id)!.preview = f.preview;
  }
  const last = page.at(-1);
  const total = after ? undefined : Number((await (await db()).query('SELECT count(*) FROM projects WHERE owner = $1 AND example = $2', [user.id, examples])).rows[0].count);
  return NextResponse.json({
    total,
    items: page.map((r) => ({ id: r.id, name: r.name, example: r.example || undefined, cards: r.cards, preview: r.preview, updatedAt: Number(r.updated), shared: r.code ?? undefined })),
    next: rows.length > limit && last ? cursor.encode(last.ts, last.id) : null,
  });
});
