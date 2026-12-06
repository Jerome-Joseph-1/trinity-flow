import { createPolarCore } from '@polar-sh/sdk/2026-10';
import { iterListSubscriptions } from '@polar-sh/sdk/2026-10/services/subscriptions';
import { listProducts } from '@polar-sh/sdk/2026-10/services/products';
import { FREE_LIMIT, PRO_LIMIT, db } from './server';
import { PLANS } from './plans';

// Polar is the merchant of record: it runs checkout, tax, receipts, refunds and the customer portal.
// We only mirror subscription state (from webhooks plus a nightly resync) to decide who is Pro.
export const polarEnvironment = process.env.POLAR_SERVER === 'sandbox' ? 'sandbox' : 'production';
export const billingEnabled = () => !!(process.env.POLAR_ACCESS_TOKEN && process.env.POLAR_PRODUCT_MONTHLY && process.env.POLAR_PRODUCT_YEARLY);
export const polar = () => createPolarCore({ accessToken: process.env.POLAR_ACCESS_TOKEN!, environment: polarEnvironment });
export const GRACE_DAYS = 14;

type PolarSubscription = {
  id: string; status: string; customer_id: string; product_id: string; amount: number; currency: string; recurring_interval: string;
  current_period_end: string | null; cancel_at_period_end: boolean; canceled_at: string | null; ended_at: string | null;
  past_due_at?: string | null; modified_at: string | null; created_at: string;
  customer?: { external_id?: string | null; email?: string | null };
};

/** Idempotent and order-safe: an older event never overwrites newer state, and a manual owner link is kept. */
export async function saveSubscription(s: PolarSubscription) {
  const pool = await db();
  let owner = s.customer?.external_id ?? null;
  if (!owner && s.customer?.email) owner = (await pool.query('SELECT owner FROM accounts WHERE lower(owner) = lower($1)', [s.customer.email])).rows[0]?.owner ?? null;
  await pool.query(
    `INSERT INTO subscriptions (id, owner, customer_id, customer_email, product_id, status, recurring_interval, amount, currency,
       current_period_end, cancel_at_period_end, canceled_at, ended_at, past_due_at, modified_at, data, synced_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16, now())
     ON CONFLICT (id) DO UPDATE SET owner = coalesce(subscriptions.owner, excluded.owner), customer_email = excluded.customer_email,
       product_id = excluded.product_id, status = excluded.status, recurring_interval = excluded.recurring_interval, amount = excluded.amount,
       currency = excluded.currency, current_period_end = excluded.current_period_end, cancel_at_period_end = excluded.cancel_at_period_end,
       canceled_at = excluded.canceled_at, ended_at = excluded.ended_at, past_due_at = excluded.past_due_at,
       modified_at = excluded.modified_at, data = excluded.data, synced_at = now()
     WHERE subscriptions.modified_at IS NULL OR excluded.modified_at IS NULL OR excluded.modified_at >= subscriptions.modified_at`,
    [s.id, owner, s.customer_id, s.customer?.email ?? null, s.product_id, s.status, s.recurring_interval, s.amount, s.currency,
      s.current_period_end, s.cancel_at_period_end, s.canceled_at, s.ended_at, s.past_due_at ?? null, s.modified_at ?? s.created_at, JSON.stringify(s)]);
}

/** Pulls every subscription from Polar. Fixes anything a missed or failed webhook left behind. */
export async function resyncSubscriptions() {
  let n = 0;
  for await (const s of iterListSubscriptions(polar())({ limit: 100 })) { await saveSubscription(s as unknown as PolarSubscription); n++; }
  return n;
}

export type PlanInfo = {
  plan: 'free' | 'pro'; limit: number; source?: 'subscription' | 'grant';
  status?: string; periodEnd?: string | null; cancelAtPeriodEnd?: boolean; graceEnds?: string | null; grantUntil?: string | null;
};

/** Pro while a subscription is active or trialing, during a 14-day grace after a failed payment, or while an admin grant runs. */
/** Pass the transaction's client when calling inside one, so it doesn't wait for a second connection from the pool. */
export async function planFor(owner: string, c?: Pick<import('pg').PoolClient, 'query'>): Promise<PlanInfo> {
  const pool = c ?? await db();
  const grant = (await pool.query('SELECT until FROM grants WHERE owner = $1 AND until > now()', [owner])).rows[0];
  const subs = (await pool.query('SELECT * FROM subscriptions WHERE owner = $1 ORDER BY modified_at DESC NULLS LAST', [owner])).rows;
  const live = subs.find((s) => s.status === 'active' || s.status === 'trialing');
  if (live) return { plan: 'pro', limit: PRO_LIMIT, source: 'subscription', status: live.status, periodEnd: live.current_period_end, cancelAtPeriodEnd: live.cancel_at_period_end };
  const due = subs.find((s) => s.status === 'past_due' || s.status === 'unpaid');
  const dueSince = due && new Date(due.past_due_at ?? due.modified_at ?? Date.now());
  const graceEnds = dueSince && new Date(dueSince.getTime() + GRACE_DAYS * 86400000);
  if (due && graceEnds && graceEnds > new Date()) return { plan: 'pro', limit: PRO_LIMIT, source: 'subscription', status: 'past_due', graceEnds: graceEnds.toISOString() };
  if (grant) return { plan: 'pro', limit: PRO_LIMIT, source: 'grant', grantUntil: grant.until };
  return { plan: 'free', limit: FREE_LIMIT, status: subs[0]?.status };
}

/** Current prices straight from Polar, so the price shown is always the price charged. Falls back to the configured launch prices. */
export async function currentPrices() {
  const fallback = { monthly: PLANS.monthly.launch, yearly: PLANS.yearly.launch };
  if (!billingEnabled()) return fallback;
  try {
    const res = await listProducts(polar())({ id: [process.env.POLAR_PRODUCT_MONTHLY!, process.env.POLAR_PRODUCT_YEARLY!] });
    const price = (id: string) => {
      const p = res.items.find((x) => x.id === id)?.prices?.[0] as { price_amount?: number } | undefined;
      return p?.price_amount ? p.price_amount / 100 : undefined;
    };
    return { monthly: price(process.env.POLAR_PRODUCT_MONTHLY!) ?? fallback.monthly, yearly: price(process.env.POLAR_PRODUCT_YEARLY!) ?? fallback.yearly };
  } catch { return fallback; }
}
