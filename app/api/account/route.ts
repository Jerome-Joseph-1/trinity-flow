import { NextResponse } from 'next/server';
import { DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { billingEnabled, cancelNow, chargeable, planFor } from '@/lib/billing';
import { bucket, db, s3, withUser } from '@/lib/server';

// Deletes everything stored for the account. A running paid subscription must be cancelled first,
// so nobody keeps paying for an account that no longer exists.
export const DELETE = () => withUser(async (user) => {
  const plan = await planFor(user.id);
  if (plan.source === 'subscription' && !plan.cancelAtPeriodEnd)
    return NextResponse.json({ error: 'Cancel your subscription in Manage billing first, then delete your account.' }, { status: 409 });
  // A paused subscription, or one whose payment failed a while ago, gives no Pro but could still resume and charge.
  if (billingEnabled()) {
    try { for (const s of await chargeable(user.id)) if (s.status !== 'active') await cancelNow(s.id); }
    catch (e) { console.error(e); return NextResponse.json({ error: 'Couldn’t close your subscription, so nothing was deleted. Try again in a few minutes.' }, { status: 502 }); }
  }
  const pool = await db();
  const keys = (await pool.query('SELECT key FROM images WHERE owner = $1', [user.id])).rows.map((r) => r.key as string);
  for (let i = 0; i < keys.length; i += 1000)
    await s3().send(new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })) } }));
  for (const t of ['images', 'shares', 'projects', 'desks', 'grants', 'accounts']) await pool.query(`DELETE FROM ${t} WHERE owner = $1`, [user.id]);
  await pool.query('DELETE FROM project_members WHERE email = $1', [user.email.trim().toLowerCase()]); // boards others shared with this account
  await pool.query('UPDATE subscriptions SET owner = NULL WHERE owner = $1', [user.id]); // billing history stays with Dodo Payments
  await pool.query("INSERT INTO admin_log (action) VALUES ('account.deleted')"); // no personal data kept
  return NextResponse.json({ ok: true });
});
