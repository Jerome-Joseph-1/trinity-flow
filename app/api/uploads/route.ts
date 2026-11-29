import { NextResponse } from 'next/server';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { planFor } from '@/lib/billing';
import { bucket, db, ownerPrefix, s3, storageFull, usage, withUser, s3Public } from '@/lib/server';
import { MAX_UPLOAD, UPLOAD_TYPES, extOf } from '@/lib/uploads';

// Step 1 of a direct upload: check type, size and quota, reserve the space, and hand back a
// short-lived URL that only accepts exactly this file type and byte length.
export const POST = (req: Request) => withUser(async (user) => {
  const { name, type, size } = await req.json();
  const ext = extOf(String(name));
  if (!UPLOAD_TYPES[type]?.includes(ext)) return NextResponse.json({ error: 'Use a JPEG, PNG, WebP or GIF image.' }, { status: 415 });
  if (!Number.isInteger(size) || size <= 0 || size > MAX_UPLOAD) return NextResponse.json({ error: 'Images must be under 25 MB.' }, { status: 413 });
  const [used, { limit }] = await Promise.all([usage(user.id), planFor(user.id)]);
  if (used + size > limit) return storageFull(`This image is ${(size / 1048576).toFixed(1)} MB and you have ${(Math.max(0, limit - used) / 1048576).toFixed(1)} MB left.`);
  const key = `${ownerPrefix(user)}/${crypto.randomUUID()}.${ext === 'jpeg' ? 'jpg' : ext}`;
  await (await db()).query("INSERT INTO images (key, owner, size, status, mime) VALUES ($1, $2, $3, 'pending', $4)", [key, user.id, size, type]);
  const url = await getSignedUrl(s3Public(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: type, ContentLength: size }), { expiresIn: 300 });
  return NextResponse.json({ key, url, src: `/api/images/${key}` });
});
