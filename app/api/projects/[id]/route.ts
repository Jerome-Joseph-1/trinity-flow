import { NextResponse } from 'next/server';
import { planFor } from '@/lib/billing';
import { previewOf } from '@/lib/preview';
import { CARD_TEXT_CAP, TEXT_ALLOWANCE, db, markOrphans, ownerPrefix, storageFull, syncImageRefs, tx, usage, withUser } from '@/lib/server';
import { imageSrcs, type CardNode } from '@/lib/types';

type Ctx = { params: Promise<{ id: string }> };
const PROJECT_CAP = 20 * 1024 * 1024; // one document; images live in the bucket, so this is a lot of text
// Images may only be this account's uploads, the bundled examples, or inline image data. Anything else
// (e.g. an outside URL) would make people viewing a shared board load it and reveal their address to that server.
const SAFE_SRC = /^(\/api\/images\/[0-9a-f]{24}\/[0-9a-f-]{36}(\.(jpe?g|png|webp|gif))?|\/(examples|sample)\/[\w./-]+|data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+)$/;

export const GET = (_req: Request, { params }: Ctx) => withUser(async (user) => {
  const { id } = await params;
  const { rows } = await (await db()).query('SELECT p.data, s.code FROM projects p LEFT JOIN shares s ON s.project_id = p.id WHERE p.id = $1 AND p.owner = $2', [id, user.id]);
  return rows[0] ? NextResponse.json({ ...rows[0].data, shared: rows[0].code ?? undefined }) : NextResponse.json({ error: 'Not found' }, { status: 404 });
});

export const PUT = (req: Request, { params }: Ctx) => withUser(async (user) => {
  const { id } = await params;
  const body = await req.text();
  if (body.length > PROJECT_CAP) return NextResponse.json({ error: 'This project is too large to save. Split it into more projects.' }, { status: 413 });
  const { shared: _, ...data } = JSON.parse(body); // share state lives in its own table
  if (data?.id !== id || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) return NextResponse.json({ error: 'Invalid project' }, { status: 400 });
  const mine = `/api/images/${ownerPrefix(user)}/`;
  const badSrc = (src: unknown) => src != null && src !== '' && (typeof src !== 'string' || !SAFE_SRC.test(src) || src.includes('..') || (src.startsWith('/api/images/') && !src.startsWith(mine)));
  const srcsOf = (n: CardNode) => (n?.data ? [n.data.src, ...(Array.isArray(n.data.images) ? n.data.images.map((i) => i?.src) : [])] : []);
  if (data.nodes.some((n: CardNode) => n?.data?.images !== undefined && !Array.isArray(n.data.images)) || data.nodes.some((n: CardNode) => srcsOf(n).some(badSrc)))
    return NextResponse.json({ error: 'A card has an image from an address that isn’t allowed.' }, { status: 400 });
  if (data.nodes.some((n: unknown) => JSON.stringify(n).length > CARD_TEXT_CAP)) return NextResponse.json({ error: 'A card can hold up to 100 KB of text. Split it into more cards.' }, { status: 413 });
  const size = Buffer.byteLength(JSON.stringify(data));
  return tx(async (c) => {
    // Lock this project's row so concurrent saves apply in order; check ownership before touching anything.
    const existing = (await c.query('SELECT owner, size FROM projects WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (existing && existing.owner !== user.id) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    // Saves that keep or shrink the project always succeed; growth must fit the plan plus the text allowance.
    const old = Number(existing?.size ?? 0);
    if (size > old) {
      const { limit } = await planFor(user.id);
      if ((await usage(user.id)) - old + size > limit + TEXT_ALLOWANCE) return storageFull();
    }
    const { rowCount } = await c.query(
      `INSERT INTO projects (id, owner, data, preview, updated_at) VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (id) DO UPDATE SET data = excluded.data, preview = excluded.preview, updated_at = now() WHERE projects.owner = excluded.owner`,
      [id, user.id, data, previewOf(data.nodes, data.edges)]);
    if (!rowCount) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await syncImageRefs(c, id, user.id, (data.nodes as CardNode[]).flatMap((n) => (n?.data ? imageSrcs(n.data) : [])));
    return NextResponse.json({ ok: true });
  });
});

export const DELETE = (_req: Request, { params }: Ctx) => withUser(async (user) => {
  const { id } = await params;
  await tx(async (c) => {
    const keys = (await c.query('DELETE FROM image_refs r USING projects p WHERE r.project_id = p.id AND p.id = $1 AND p.owner = $2 RETURNING r.key', [id, user.id])).rows.map((r) => r.key);
    await c.query('DELETE FROM shares WHERE project_id = $1 AND owner = $2', [id, user.id]);
    await c.query('DELETE FROM projects WHERE id = $1 AND owner = $2', [id, user.id]);
    await markOrphans(c, keys); // their images are removed by the nightly cleanup a day later
  });
  return NextResponse.json({ ok: true });
});
