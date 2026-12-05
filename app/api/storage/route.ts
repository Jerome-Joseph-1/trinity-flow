import { NextResponse } from 'next/server';
import { DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { previewOf } from '@/lib/preview';
import { bucket, cursor, db, pageSize, s3, tx, withUser } from '@/lib/server';
import { cardImages, fromImages, imageSrcs, type CardNode, type Project } from '@/lib/types';

// Storage manager: per-project sizes and the biggest images first (with the projects using them),
// a page at a time. `?cursor=` continues the image list.
export const GET = (req: Request) => withUser(async (user) => {
  const pool = await db();
  const after = cursor.decode(new URL(req.url).searchParams.get('cursor'));
  const limit = pageSize(req, 60, 100);
  const projects = after ? [] : (await pool.query('SELECT id, name, size FROM projects WHERE owner = $1 ORDER BY size DESC LIMIT 100', [user.id])).rows;
  const images = (await pool.query(
    `SELECT i.key, i.size, i.created_at,
       coalesce((SELECT array_agg(p.name ORDER BY p.name) FROM image_refs r JOIN projects p ON p.id = r.project_id WHERE r.key = i.key), '{}') AS projects
     FROM images i
     WHERE i.owner = $1 AND i.status = 'ready' AND ($2::bigint IS NULL OR (i.size, i.key) < ($2::bigint, $3))
     ORDER BY i.size DESC, i.key DESC LIMIT $4`, [user.id, after?.[0] ?? null, after?.[1] ?? '', limit + 1])).rows;
  const page = images.slice(0, limit), last = page.at(-1);
  return NextResponse.json({
    projects: projects.map((p) => ({ ...p, size: Number(p.size) })),
    images: page.map((i) => ({ ...i, size: Number(i.size), src: `/api/images/${i.key}` })),
    next: images.length > limit && last ? cursor.encode(Number(last.size), last.key) : null,
  });
});

// Deleting images also removes the cards that show them (and those cards' connections).
export const DELETE = (req: Request) => withUser(async (user) => {
  const { keys } = await req.json() as { keys: string[] };
  if (!Array.isArray(keys) || !keys.length || keys.length > 300) return NextResponse.json({ error: 'Nothing to delete.' }, { status: 400 });
  const { owned, freed } = await tx(async (c) => {
    const owned = (await c.query('SELECT key FROM images WHERE owner = $1 AND key = ANY($2)', [user.id, keys])).rows.map((r) => r.key as string);
    if (!owned.length) return { owned, freed: 0 };
    const srcs = new Set(owned.map((k) => `/api/images/${k}`));
    const projects = (await c.query(
      'SELECT p.id, p.data FROM projects p WHERE p.owner = $1 AND p.id IN (SELECT project_id FROM image_refs WHERE key = ANY($2)) FOR UPDATE', [user.id, owned])).rows;
    // Projects are locked before images, the same order a save uses, so the two can't deadlock.
    for (const { id, data } of projects as { id: string; data: Project }[]) {
      // A card loses the deleted pictures; one left with none of the pictures it had is removed.
      const kept = (n: CardNode) => cardImages(n.data).filter((i) => !srcs.has(i.src.split('?')[0]));
      const gone = new Set(data.nodes.filter((n) => imageSrcs(n.data).length && !kept(n).length).map((n) => n.id));
      const nodes = data.nodes.filter((n) => !gone.has(n.id)).map((n) => (kept(n).length < cardImages(n.data).length ? { ...n, data: { ...n.data, ...fromImages(kept(n)) } } : n));
      const next = { ...data, nodes, edges: data.edges.filter((e) => !gone.has(e.source) && !gone.has(e.target)), updatedAt: Date.now() };
      await c.query('UPDATE projects SET data = $1, preview = $2, updated_at = now() WHERE id = $3', [next, previewOf(next.nodes, next.edges), id]);
    }
    // image_refs rows go with the images (ON DELETE CASCADE).
    const freed = (await c.query('DELETE FROM images WHERE owner = $1 AND key = ANY($2) RETURNING size', [user.id, owned])).rows.reduce((a, r) => a + Number(r.size), 0);
    return { owned, freed };
  });
  if (owned.length) await s3().send(new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: owned.map((Key) => ({ Key })) } })).catch(console.error);
  return NextResponse.json({ freed });
});
