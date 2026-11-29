'use server';
import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import { updateSubscriptions } from '@polar-sh/sdk/2026-10/services/subscriptions';
import { currentUser } from '@/auth';
import { billingEnabled, polar, resyncSubscriptions, saveSubscription } from '@/lib/billing';
import { db, isAdmin } from '@/lib/server';

// Every action re-checks the admin, records what happened, and refreshes the page.
async function act(action: string, target: string | null, fn: () => Promise<unknown>) {
  const user = await currentUser();
  if (!isAdmin(user)) notFound();
  const pool = await db();
  try {
    const detail = await fn();
    await pool.query('INSERT INTO admin_log (action, target, detail) VALUES ($1, $2, $3)', [action, target, JSON.stringify({ ok: true, detail })]);
  } catch (e) {
    await pool.query('INSERT INTO admin_log (action, target, detail) VALUES ($1, $2, $3)', [action, target, JSON.stringify({ ok: false, error: String(e) })]);
  }
  revalidatePath('/admin');
}

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export async function grantPro(f: FormData) {
  const owner = str(f, 'owner'), days = Math.max(1, Math.min(3650, Number(str(f, 'days')) || 30)), note = str(f, 'note');
  await act('grant.pro', owner, async () => {
    if (!owner) throw new Error('Account email is required');
    await (await db()).query(
      `INSERT INTO grants (owner, until, note) VALUES ($1, now() + make_interval(days => $2), $3)
       ON CONFLICT (owner) DO UPDATE SET until = excluded.until, note = excluded.note, created_at = now()`, [owner, days, note]);
    return { days, note };
  });
}

export async function revokeGrant(f: FormData) {
  const owner = str(f, 'owner');
  await act('grant.revoke', owner, () => db().then((p) => p.query('DELETE FROM grants WHERE owner = $1', [owner])).then((r) => ({ removed: r.rowCount })));
}

export async function linkSubscription(f: FormData) {
  const id = str(f, 'id'), owner = str(f, 'owner') || null;
  await act('subscription.link', id, () => db().then((p) => p.query('UPDATE subscriptions SET owner = $1 WHERE id = $2', [owner, id])).then((r) => ({ updated: r.rowCount })));
}

export async function resyncAll() {
  await act('subscription.resync', null, async () => {
    if (!billingEnabled()) throw new Error('Polar is not configured');
    return { count: await resyncSubscriptions() };
  });
}

// Changes made in Polar come back as webhooks too; saving the response here updates the page at once.
async function update(id: string, body: Record<string, unknown>) {
  if (!billingEnabled()) throw new Error('Polar is not configured');
  const s = await updateSubscriptions(polar())(id, body as never);
  await saveSubscription(s as never);
}
export async function cancelAtPeriodEnd(f: FormData) { const id = str(f, 'id'); await act('subscription.cancel', id, () => update(id, { cancel_at_period_end: true })); }
export async function uncancel(f: FormData) { const id = str(f, 'id'); await act('subscription.uncancel', id, () => update(id, { cancel_at_period_end: false })); }
export async function revokeNow(f: FormData) { const id = str(f, 'id'); await act('subscription.revoke', id, () => update(id, { revoke: true })); }
