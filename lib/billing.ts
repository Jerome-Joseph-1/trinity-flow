import { FREE_LIMIT, PRO_LIMIT, db } from './server';
import { PLANS } from './plans';
import { createPortal, getProduct, getSubscription, listSubscriptions, updateSubscription, webhookSecretOk, type DodoProduct, type DodoSubscription } from './dodo';

// Dodo Payments is the merchant of record: it runs checkout, tax, receipts, refunds and the customer portal.
// We only mirror subscription state (when a webhook says it changed, when a buyer returns from checkout, and in a
// nightly resync) to decide who is Pro. Dodo is always asked for the current state; webhook bodies are never trusted for it.

/** Needs the webhook secret too: without it people could pay and not get Pro until the nightly resync. */
export const billingEnabled = () => !!(process.env.DODO_PAYMENTS_API_KEY && process.env.DODO_PRODUCT_MONTHLY && process.env.DODO_PRODUCT_YEARLY
  && webhookSecretOk(process.env.DODO_PAYMENTS_WEBHOOK_KEY));
export const productFor = (plan: 'monthly' | 'yearly') => (plan === 'yearly' ? process.env.DODO_PRODUCT_YEARLY! : process.env.DODO_PRODUCT_MONTHLY!);
export const GRACE_DAYS = 14;

/** Dodo statuses that can still charge the customer. Someone in one of these is sent to the portal, never to a second checkout. */
const CHARGEABLE = ['active', 'past_due', 'on_hold', 'paused'];

/**
 * Stores what Dodo said at `observed` (a database timestamp taken *before* asking). Dodo's subscriptions have no
 * "updated at", so this is what stops a slow, older answer from overwriting a newer one. Idempotent; a manual owner link is kept.
 * Returns the linked account, or null if nobody matches or the subscription isn't for Pro.
 */
export async function saveSubscription(s: DodoSubscription, observed: string): Promise<string | null> {
  const pool = await db();
  // The Dodo account may sell other things. A subscription already stored stays ours even after the product IDs change,
  // so people on an earlier price keep Pro.
  const ours = [process.env.DODO_PRODUCT_MONTHLY, process.env.DODO_PRODUCT_YEARLY].includes(s.product_id)
    || (await pool.query('SELECT 1 FROM subscriptions WHERE id = $1', [s.subscription_id])).rows.length > 0;
  if (!ours) return null;
  const email = s.customer.email;
  const match = (await pool.query('SELECT owner FROM accounts WHERE lower(owner) = lower($1) ORDER BY owner = $1 DESC LIMIT 1', [email])).rows[0]?.owner ?? null;
  // past_due_at is when payment first failed, and starts the grace period. It survives past_due → on_hold, and is only
  // set for a subscription that had been paid for: one whose very first payment fails never gets free time.
  // modified_at moves only when something changed, so the nightly resync doesn't reorder the admin list.
  await pool.query(
    `INSERT INTO subscriptions AS t (id, owner, customer_id, customer_email, product_id, status, recurring_interval, amount, currency,
       current_period_end, cancel_at_period_end, canceled_at, ended_at, past_due_at, modified_at, synced_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, CASE WHEN $6 IN ('cancelled', 'expired', 'failed') THEN $12::timestamptz END,
       CASE WHEN $6 = 'past_due' THEN $13::timestamptz END, $13, $13)
     ON CONFLICT (id) DO UPDATE SET owner = coalesce(t.owner, excluded.owner), customer_id = excluded.customer_id, customer_email = excluded.customer_email,
       product_id = excluded.product_id, status = excluded.status, recurring_interval = excluded.recurring_interval, amount = excluded.amount,
       currency = excluded.currency, current_period_end = excluded.current_period_end, cancel_at_period_end = excluded.cancel_at_period_end,
       canceled_at = excluded.canceled_at, ended_at = excluded.ended_at,
       past_due_at = CASE WHEN excluded.status IN ('past_due', 'on_hold')
         THEN coalesce(t.past_due_at, CASE WHEN excluded.status = 'past_due' OR t.status = 'active' THEN excluded.synced_at END) END,
       modified_at = CASE WHEN (t.status, t.product_id, t.amount, t.currency, t.current_period_end, t.cancel_at_period_end)
         IS DISTINCT FROM (excluded.status, excluded.product_id, excluded.amount, excluded.currency, excluded.current_period_end, excluded.cancel_at_period_end)
         THEN excluded.synced_at ELSE t.modified_at END,
       synced_at = excluded.synced_at
     WHERE excluded.synced_at >= t.synced_at`,
    [s.subscription_id, match, s.customer.customer_id, email, s.product_id, s.status, s.payment_frequency_interval.toLowerCase(), s.recurring_pre_tax_amount,
      s.currency, s.next_billing_date, s.cancel_at_next_billing_date, s.cancelled_at ?? null, observed]);
  return (await pool.query('SELECT owner FROM subscriptions WHERE id = $1', [s.subscription_id])).rows[0]?.owner ?? null;
}

// As text: a JavaScript Date would drop the microseconds and could make a newer answer look older.
const dbNow = async (): Promise<string> => (await (await db()).query('SELECT clock_timestamp()::text AS t')).rows[0].t;

/** Reads one subscription from Dodo and stores it. */
export async function syncSubscription(id: string) {
  const observed = await dbNow();
  const s = await getSubscription(id);
  return { status: s.status, owner: await saveSubscription(s, observed) };
}

/** Pulls every subscription from Dodo. Fixes anything a missed or failed webhook left behind. */
export async function resyncSubscriptions() {
  let n = 0;
  for (let page = 0; ; page++) {
    const observed = await dbNow();
    const items = await listSubscriptions(page);
    if (!items.length) return n;
    for (const s of items) { await saveSubscription(s, observed); n++; }
  }
}

/** Changes a subscription in Dodo, then stores the result without waiting for the webhook. */
export async function changeSubscription(id: string, body: Record<string, unknown>) {
  await updateSubscription(id, body);
  return syncSubscription(id);
}

/** Ends a subscription now. Already ended counts as done. */
export async function cancelNow(id: string) {
  try { await changeSubscription(id, { status: 'cancelled', cancel_reason: 'cancelled_by_merchant' }); }
  catch (e) { if (!['cancelled', 'expired', 'failed'].includes((await syncSubscription(id)).status)) throw e; }
}

/** This account's subscriptions that could still charge it, the one worth managing first. */
export async function chargeable(owner: string): Promise<{ id: string; status: string; customer_id: string }[]> {
  return (await (await db()).query(
    `SELECT id, status, customer_id FROM subscriptions WHERE owner = $1 AND status = ANY($2)
     ORDER BY array_position($2, status), modified_at DESC`, [owner, CHARGEABLE])).rows;
}

/** A link to Dodo's portal for this account (change plan, update card, invoices, cancel), or null if it never subscribed. */
export async function portalLink(owner: string, returnUrl: string) {
  const customer = (await chargeable(owner))[0]?.customer_id ?? (await (await db()).query(
    "SELECT customer_id FROM subscriptions WHERE owner = $1 ORDER BY modified_at DESC LIMIT 1", [owner])).rows[0]?.customer_id;
  return customer ? createPortal(customer, returnUrl) : null;
}

export type PlanInfo = {
  plan: 'free' | 'pro'; limit: number; source?: 'subscription' | 'grant';
  status?: string; periodEnd?: string | null; cancelAtPeriodEnd?: boolean; graceEnds?: string | null; grantUntil?: string | null;
};

/** Pro while a subscription is active (trials included), during a 14-day grace after a failed renewal, or while an admin grant runs. */
/** Pass the transaction's client when calling inside one, so it doesn't wait for a second connection from the pool. */
export async function planFor(owner: string, c?: Pick<import('pg').PoolClient, 'query'>): Promise<PlanInfo> {
  const pool = c ?? await db();
  const grant = (await pool.query('SELECT until FROM grants WHERE owner = $1 AND until > now()', [owner])).rows[0];
  const subs = (await pool.query('SELECT * FROM subscriptions WHERE owner = $1 ORDER BY modified_at DESC NULLS LAST', [owner])).rows;
  // With two (someone paid twice), one that renews wins over one that's ending.
  const active = subs.filter((s) => s.status === 'active');
  const live = active.find((s) => !s.cancel_at_period_end) ?? active[0];
  if (live) return { plan: 'pro', limit: PRO_LIMIT, source: 'subscription', status: live.status, periodEnd: live.current_period_end, cancelAtPeriodEnd: live.cancel_at_period_end };
  // on_hold is Dodo's state after a failed renewal once its own retries window is over, or straight away if it has none.
  const graceEnd = (s: { past_due_at: Date | null }) => (s.past_due_at ? new Date(s.past_due_at).getTime() + GRACE_DAYS * 86400000 : 0);
  const due = subs.filter((s) => s.status === 'past_due' || s.status === 'on_hold').sort((a, b) => graceEnd(b) - graceEnd(a))[0];
  if (due && graceEnd(due) > Date.now()) return { plan: 'pro', limit: PRO_LIMIT, source: 'subscription', status: 'past_due', graceEnds: new Date(graceEnd(due)).toISOString() };
  if (grant) return { plan: 'pro', limit: PRO_LIMIT, source: 'grant', grantUntil: grant.until };
  return { plan: 'free', limit: FREE_LIMIT, status: subs[0]?.status };
}

/** The price charged per renewal in dollars, or undefined if the product isn't what the pricing page describes. */
function usdPrice({ price: p }: DodoProduct, interval: 'Month' | 'Year') {
  if (p.type !== 'recurring_price' || p.currency !== 'USD' || !p.price || p.payment_frequency_count !== 1 || p.payment_frequency_interval !== interval) return undefined;
  const bps = p.discount_bps ?? (p.discount ?? 0) * 100;
  return Math.round(p.price * (1 - bps / 10000)) / 100;
}

/** Current prices straight from Dodo, so the price shown is the price charged. Falls back to the configured launch prices. */
export async function currentPrices() {
  const fallback = { monthly: PLANS.monthly.launch, yearly: PLANS.yearly.launch };
  if (!billingEnabled()) return fallback;
  const price = async (plan: 'monthly' | 'yearly', interval: 'Month' | 'Year') => {
    try {
      const usd = usdPrice(await getProduct(productFor(plan)), interval);
      if (usd === undefined) console.error(`The Dodo product for the ${plan} plan must be a subscription in USD charged every 1 ${interval}; showing the configured price instead.`);
      return usd ?? fallback[plan];
    } catch (e) { console.error(e); return fallback[plan]; }
  };
  const [monthly, yearly] = await Promise.all([price('monthly', 'Month'), price('yearly', 'Year')]);
  return { monthly, yearly };
}
