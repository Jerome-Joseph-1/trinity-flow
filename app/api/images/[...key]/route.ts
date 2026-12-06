import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { bucket, db, ownerPrefix, s3, withUser, s3Public } from '@/lib/server';

type Ctx = { params: Promise<{ key: string[] }> };

// Private bucket. Owners are redirected to a short-lived signed URL. Anyone else needs a live
// share code for a project that uses this image and whose owner uploaded it; those bytes are streamed from here.
export async function GET(req: Request, { params }: Ctx) {
  const key = (await params).key.join('/');
  const share = new URL(req.url).searchParams.get('share');
  if (share) {
    const { rowCount } = await (await db()).query(
      `SELECT 1 FROM shares s JOIN image_refs r ON r.project_id = s.project_id AND r.key = $2
       JOIN images i ON i.key = r.key AND i.owner = s.owner AND i.status = 'ready' WHERE s.code = $1`, [share, key]);
    if (!rowCount) return new Response('Not found', { status: 404 });
    const obj = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
    return new Response(obj.Body!.transformToWebStream(), { headers: { 'Content-Type': obj.ContentType ?? 'application/octet-stream', 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
  }
  return withUser(async (user) => {
    // Your own images, and those of boards you were invited to: on them, or added to them and not yet saved.
    if (!key.startsWith(`${ownerPrefix(user)}/`)) {
      const { rowCount } = await (await db()).query(
        `SELECT 1 FROM images i WHERE i.key = $1 AND i.status = 'ready' AND EXISTS (
           SELECT 1 FROM project_members m WHERE m.email = $2 AND (m.project_id = i.project_id OR m.project_id IN (SELECT project_id FROM image_refs WHERE key = i.key)))`,
        [key, user.email.trim().toLowerCase()]);
      if (!rowCount) return new Response('Not found', { status: 404 });
    }
    if (new URL(req.url).searchParams.has('raw')) { // same-origin bytes, used by Download everything
      const obj = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
      return new Response(obj.Body!.transformToWebStream(), { headers: { 'Content-Type': obj.ContentType ?? 'application/octet-stream', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    const url = await getSignedUrl(s3Public(), new GetObjectCommand({ Bucket: bucket(), Key: key }), { expiresIn: 600 });
    return new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'private, max-age=300' } });
  });
}
