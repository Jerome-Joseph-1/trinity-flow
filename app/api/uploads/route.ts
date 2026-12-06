import { NextResponse } from 'next/server';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { planFor } from '@/lib/billing';
import { access, canEdit } from '@/lib/boards';
import { bucket, db, prefixOf, s3, storageFull, usage, withUser, s3Public } from '@/lib/server';
import { MAX_UPLOAD, UPLOAD_TYPES, extOf } from '@/lib/uploads';

// Step 1 of a direct upload: check type, size and quota, reserve the space, and hand back a
// short-lived URL that only accepts exactly this file type and byte length.
export const POST = (req: Request) => withUser(async (user) => {
  const { name, type, size, projectId } = await req.json();
  // An image added to someone else's board (as an editor) is stored and counted as the board owner's.
  let owner = user.id;
  if (projectId != null) {
    const a = await access(await db(), String(projectId), user);
    if (!canEdit(a?.role)) return NextResponse.json({ error: 'You can’t add images to this board.' }, { status: 403 });
    owner = a.owner;
  }
  const ext = extOf(String(name));
  if (!UPLOAD_TYPES[type]?.includes(ext)) return NextResponse.json({ error: 'Use a JPEG, PNG, WebP or GIF image.' }, { status: 415 });
  if (!Number.isInteger(size) || size <= 0 || size > MAX_UPLOAD) return NextResponse.json({ error: 'Images must be under 25 MB.' }, { status: 413 });
  const [used, { limit }] = await Promise.all([usage(owner), planFor(owner)]);
  if (used + size > limit) return storageFull(owner === user.id ? `This image is ${(size / 1048576).toFixed(1)} MB and you have ${(Math.max(0, limit - used) / 1048576).toFixed(1)} MB left.`
    : 'The board owner’s storage is full, so no more images can be added to this board.');
  const key = `${prefixOf(owner)}/${crypto.randomUUID()}.${ext === 'jpeg' ? 'jpg' : ext}`;
  await (await db()).query("INSERT INTO images (key, owner, size, status, mime, uploaded_by, project_id) VALUES ($1, $2, $3, 'pending', $4, $5, $6)",
    [key, owner, size, type, user.id, projectId == null ? null : String(projectId)]);
  const url = await getSignedUrl(s3Public(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: type, ContentLength: size }), { expiresIn: 300 });
  return NextResponse.json({ key, url, src: `/api/images/${key}` });
});
