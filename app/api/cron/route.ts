import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { billingEnabled, resyncSubscriptions } from '@/lib/billing';
import { bucket, db, s3 } from '@/lib/server';

// Daily housekeeping (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`):
// resync subscriptions from Dodo Payments, delete abandoned uploads and images no project has used for a day.
export async function GET(req: Request) {
  const expected = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ''}`), given = Buffer.from(req.headers.get('authorization') ?? '');
  if ((process.env.CRON_SECRET ?? '').length < 16 || given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response('Not found', { status: 404 });
  const pool = await db();
  const result: Record<string, unknown> = {};
  if (billingEnabled()) result.subscriptions = await resyncSubscriptions().catch((e) => `failed: ${e}`);
  // Abandoned uploads and images nothing has used for a day, in bounded batches (both lists are indexed).
  let removed = 0;
  for (let batch = 0; batch < 20; batch++) {
    const { rows } = await pool.query(
      `DELETE FROM images WHERE key IN (
         (SELECT key FROM images WHERE status = 'pending' AND created_at < now() - interval '1 hour' LIMIT 1000)
         UNION ALL
         (SELECT key FROM images i WHERE orphaned_at < now() - interval '1 day' AND NOT EXISTS (SELECT 1 FROM image_refs r WHERE r.key = i.key) LIMIT 1000))
       RETURNING key`);
    if (!rows.length) break;
    await s3().send(new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: rows.slice(0, 1000).map((r) => ({ Key: r.key })) } }));
    if (rows.length > 1000) await s3().send(new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: rows.slice(1000).map((r) => ({ Key: r.key })) } }));
    removed += rows.length;
  }
  result.imagesRemoved = removed;
  await pool.query("DELETE FROM webhook_events WHERE received_at < now() - interval '90 days'");
  return NextResponse.json(result);
}
