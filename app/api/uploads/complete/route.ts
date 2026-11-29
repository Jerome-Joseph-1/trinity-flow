import { NextResponse } from 'next/server';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { fileTypeFromBuffer } from 'file-type';
import { bucket, db, ownerPrefix, s3, withUser } from '@/lib/server';

// Step 2: confirm the object really is what was reserved — right owner, exact size, and the
// file's own bytes match the declared image type. Anything else is deleted.
export const POST = (req: Request) => withUser(async (user) => {
  const { key } = await req.json();
  const pool = await db();
  const row = (await pool.query("SELECT size, mime FROM images WHERE key = $1 AND owner = $2 AND status = 'pending'", [key, user.id])).rows[0];
  if (!row || !String(key).startsWith(`${ownerPrefix(user)}/`)) return NextResponse.json({ error: 'Upload not found.' }, { status: 404 });
  const reject = async (error: string) => {
    await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key })).catch(() => {});
    await pool.query('DELETE FROM images WHERE key = $1', [key]);
    return NextResponse.json({ error }, { status: 422 });
  };
  try {
    const head = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    if (head.ContentLength !== Number(row.size)) return reject('The upload was incomplete. Try again.');
    const start = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key, Range: 'bytes=0-4099' }));
    const kind = await fileTypeFromBuffer(await start.Body!.transformToByteArray());
    if (kind?.mime !== row.mime) return reject('That file isn’t the image type it claims to be.');
  } catch { return reject('The upload didn’t arrive. Try again.'); }
  // Unused until a save puts it on a card; the nightly cleanup removes it if that never happens.
  await pool.query("UPDATE images SET status = 'ready', orphaned_at = now() WHERE key = $1", [key]);
  return NextResponse.json({ ok: true });
});
