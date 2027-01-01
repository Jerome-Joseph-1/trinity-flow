import { createHmac } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { resetDatabase, userOf } from './setup';
import type { DodoSubscription } from '@/lib/dodo';

const who = vi.hoisted(() => ({ user: null as { id: string; name: string; email: string } | null }));
vi.mock('@/auth', () => ({ currentUser: async () => who.user }));

const SECRET = `whsec_${Buffer.from('a-test-signing-secret-32-bytes!!').toString('base64')}`;
const CONFIG = { DODO_PAYMENTS_ENVIRONMENT: 'test_mode', DODO_PAYMENTS_API_KEY: 'key', DODO_PAYMENTS_WEBHOOK_KEY: SECRET, DODO_PRODUCT_MONTHLY: 'pdt_m', DODO_PRODUCT_YEARLY: 'pdt_y' };
Object.assign(process.env, CONFIG);

const { billingEnabled, currentPrices, planFor, resyncSubscriptions, saveSubscription, cancelNow } = await import('@/lib/billing');
const { verifyWebhook } = await import('@/lib/dodo');
const { db } = await import('@/lib/server');
const checkout = (await import('@/app/api/billing/checkout/route')).GET;
const back = (await import('@/app/api/billing/return/route')).GET;
const portal = (await import('@/app/api/billing/portal/route')).GET;
const webhook = (await import('@/app/api/billing/webhook/route')).POST;
const deleteAccount = (await import('@/app/api/account/route')).DELETE;

const DAY = 86400000, inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString();
const ann = userOf('Ann@example.com');

// ── A stand-in for Dodo's API ──
const dodo = { subs: new Map<string, DodoSubscription>(), calls: [] as { method: string; url: URL; body: any }[], down: false, products: {} as Record<string, unknown> }; // eslint-disable-line @typescript-eslint/no-explicit-any
const sub = (o: Partial<DodoSubscription> & { email?: string } = {}): DodoSubscription => {
  const { email = 'ann@example.com', ...rest } = o;
  const s: DodoSubscription = { subscription_id: 'sub_1', status: 'active', product_id: 'pdt_m', recurring_pre_tax_amount: 699, currency: 'USD', payment_frequency_interval: 'Month',
    next_billing_date: inDays(30), cancel_at_next_billing_date: false, cancelled_at: null, created_at: inDays(0), customer: { customer_id: 'cus_1', email }, ...rest };
  dodo.subs.set(s.subscription_id, s);
  return s;
};
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
  const url = new URL(input), method = init.method!, body = init.body ? JSON.parse(String(init.body)) : undefined;
  dodo.calls.push({ method, url, body });
  if (dodo.down) return json({ code: 'INTERNAL' }, 500);
  const [, kind, id, rest] = url.pathname.split('/');
  if (kind === 'checkouts') return json({ session_id: 'cks_1', checkout_url: 'https://test.checkout.dodopayments.com/session/cks_1' });
  if (kind === 'customers' && rest === 'customer-portal') return json({ link: `https://test.customer.dodopayments.com/${id}` });
  if (kind === 'products') return dodo.products[id] ? json({ price: dodo.products[id] }) : json({}, 404);
  if (kind === 'subscriptions' && !id) { const p = Number(url.searchParams.get('page_number')); return json({ items: [...dodo.subs.values()].slice(p * 2, p * 2 + 2) }); } // small pages
  const s = dodo.subs.get(id);
  if (!s) return json({}, 404);
  if (method === 'PATCH') { if (body.status === 'cancelled' && s.status === 'cancelled') return json({}, 409); Object.assign(s, body); }
  return json(s);
});

const get = (path: string) => new NextRequest(`https://flow.test${path}`);
const to = (r: Response) => r.headers.get('location');
const sign = (body: string, { id = 'msg_1', at = Math.floor(Date.now() / 1000), secret = SECRET } = {}) => ({
  'webhook-id': id, 'webhook-timestamp': String(at),
  'webhook-signature': `v1,${createHmac('sha256', Buffer.from(secret.slice(6), 'base64')).update(`${id}.${at}.${body}`).digest('base64')}` });
const send = (type: string, data: object, headers?: Record<string, string>) => {
  const body = JSON.stringify({ business_id: 'bus_1', type, timestamp: inDays(0), data });
  return webhook(new Request('https://flow.test/api/billing/webhook', { method: 'POST', body, headers: headers ?? sign(body) }));
};
const sql = async (q: string, p: unknown[] = []) => (await (await db()).query(q, p)).rows;
const plan = () => planFor(ann.id);

beforeAll(resetDatabase);
beforeEach(async () => {
  await sql('TRUNCATE subscriptions, webhook_events, accounts, grants');
  await sql('INSERT INTO accounts (owner) VALUES ($1)', [ann.id]);
  Object.assign(process.env, CONFIG);
  dodo.subs.clear(); dodo.calls.length = 0; dodo.down = false; dodo.products = {}; who.user = ann;
});

describe('webhook signatures', () => {
  it('matches the Standard Webhooks reference vector', () => {
    const body = Buffer.from('{"test": 2432232314}');
    const h = new Headers({ 'webhook-id': 'msg_p5jXN8AQM9LWM0D4loKWxJek', 'webhook-timestamp': '1614265330', 'webhook-signature': 'v1,bm9ldHU= v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=' });
    const secret = 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw';
    expect(verifyWebhook(body, h, secret, 1614265330_000)).toBe(true);
    expect(verifyWebhook(body, h, secret, 1614265330_000 + 301_000)).toBe(false);
    expect(verifyWebhook(Buffer.from('{"test": 2432232315}'), h, secret, 1614265330_000)).toBe(false);
  });

  it('rejects forged, unsigned and old events without storing anything', async () => {
    const s = sub(), body = JSON.stringify({ type: 'subscription.active', data: s });
    expect((await send('subscription.active', s, {})).status).toBe(401);
    expect((await send('subscription.active', s, sign(body))).status).toBe(401); // signature of a different body
    expect((await send('subscription.active', s, sign(body, { at: 1 }))).status).toBe(401);
    expect(await sql('SELECT 1 FROM webhook_events')).toHaveLength(0);
    expect((await plan()).plan).toBe('free');
  });

  it('does not exist, and nothing is sold, until the secret is set', async () => {
    for (const bad of ['', 'whsec_', 'whsec_c2hvcnQ=']) {
      process.env.DODO_PAYMENTS_WEBHOOK_KEY = bad;
      expect(billingEnabled()).toBe(false);
      expect((await send('subscription.active', sub())).status).toBe(404);
      expect(to(await checkout(get('/api/billing/checkout')))).toContain('billing=unavailable');
    }
  });
});

describe('subscription state', () => {
  it('turns Pro on for the account with that email, whatever its case', async () => {
    expect((await send('subscription.active', sub())).status).toBe(200);
    expect(await plan()).toMatchObject({ plan: 'pro', source: 'subscription', cancelAtPeriodEnd: false });
  });

  it('believes Dodo’s current state, not the event, so late events change nothing', async () => {
    sub({ status: 'cancelled', cancelled_at: inDays(0) });
    await send('subscription.active', { subscription_id: 'sub_1', status: 'active' });
    expect((await plan()).plan).toBe('free');
  });

  it('keeps the newest answer when two requests finish out of order', async () => {
    const [{ a, b }] = await sql("SELECT clock_timestamp()::text AS a, (clock_timestamp() + interval '1 microsecond')::text AS b");
    await saveSubscription(sub({ status: 'cancelled' }), b);
    await saveSubscription(sub({ status: 'active' }), a);
    expect((await plan()).plan).toBe('free');
  });

  it('asks Dodo to retry when it can’t finish, and recovers on the retry', async () => {
    const s = sub(); dodo.down = true;
    expect((await send('subscription.active', s)).status).toBe(500);
    expect((await sql('SELECT error FROM webhook_events'))[0].error).toContain('500');
    dodo.down = false;
    expect((await send('subscription.active', s)).status).toBe(200);
    expect((await plan()).plan).toBe('pro');
  });

  it('logs events without personal details', async () => {
    await send('payment.succeeded', { payment_id: 'pay_1', billing: { street: '1 Secret Street' }, customer: { email: 'ann@example.com' } });
    const [e] = await sql('SELECT ref, error, payload::text AS p FROM webhook_events');
    expect(e.ref).toBe('pay_1'); expect(e.error).toBeNull();
    expect(e.p).not.toContain('Secret'); expect(e.p).not.toContain('ann@');
  });

  it('ignores other products sold from the same Dodo account, but keeps people on a replaced price', async () => {
    await send('subscription.active', sub({ product_id: 'pdt_other' }));
    expect(await sql('SELECT 1 FROM subscriptions')).toHaveLength(0);
    await send('subscription.active', sub());
    process.env.DODO_PRODUCT_MONTHLY = 'pdt_m2';
    await send('subscription.renewed', sub({ next_billing_date: inDays(60) }));
    expect((await plan()).plan).toBe('pro');
    expect(new Date((await plan()).periodEnd!).getTime()).toBeGreaterThan(Date.now() + 59 * DAY);
  });

  it('keeps an unmatched payment for the admin, and a manual link survives later events', async () => {
    await send('subscription.active', sub({ email: 'other@example.com' }));
    expect((await sql('SELECT owner FROM subscriptions'))[0].owner).toBeNull();
    await sql('UPDATE subscriptions SET owner = $1', [ann.id]);
    await send('subscription.renewed', dodo.subs.get('sub_1')!);
    expect((await plan()).plan).toBe('pro');
  });

  it('stays Pro until the period ends after a cancellation', async () => {
    await send('subscription.updated', sub({ cancel_at_next_billing_date: true }));
    expect(await plan()).toMatchObject({ plan: 'pro', cancelAtPeriodEnd: true });
    await send('subscription.cancelled', sub({ status: 'cancelled', cancelled_at: inDays(0) }));
    expect((await plan()).plan).toBe('free');
  });
});

describe('failed payments', () => {
  const failedFor = (days: number) => sql(`UPDATE subscriptions SET past_due_at = past_due_at - make_interval(days => $1)`, [days]);

  it('gives 14 days once, across past_due and on_hold, and nightly resyncs don’t extend it', async () => {
    await send('subscription.active', sub());
    await send('subscription.past_due', sub({ status: 'past_due' }));
    await failedFor(13);
    await send('subscription.on_hold', sub({ status: 'on_hold' }));
    await resyncSubscriptions();
    const p = await plan();
    expect(p).toMatchObject({ plan: 'pro', status: 'past_due' });
    expect(new Date(p.graceEnds!).getTime()).toBeLessThan(Date.now() + 1.1 * DAY);
    await failedFor(2);
    await resyncSubscriptions();
    expect((await plan()).plan).toBe('free');
  });

  it('covers a renewal that goes straight to on_hold, and clears when paid', async () => {
    await send('subscription.active', sub());
    await send('subscription.on_hold', sub({ status: 'on_hold' }));
    expect((await plan()).graceEnds).toBeTruthy();
    await send('subscription.active', sub());
    expect((await plan()).graceEnds).toBeUndefined();
    expect((await sql('SELECT past_due_at FROM subscriptions'))[0].past_due_at).toBeNull();
  });

  it('gives nothing when the first payment never worked', async () => {
    for (const status of ['pending', 'failed', 'on_hold'] as const) await send(`subscription.${status}`, sub({ status }));
    expect((await plan()).plan).toBe('free');
  });
});

describe('checkout', () => {
  it('opens Dodo’s checkout for the chosen plan with the account’s own email, locked', async () => {
    expect(to(await checkout(get('/api/billing/checkout?plan=yearly')))).toBe('https://test.checkout.dodopayments.com/session/cks_1');
    const { url, body } = dodo.calls[0];
    expect(url.host).toBe('test.dodopayments.com');
    expect(body).toMatchObject({ product_cart: [{ product_id: 'pdt_y', quantity: 1 }], customer: { email: ann.email }, feature_flags: { allow_customer_editing_email: false } });
  });

  it('creates the account row the payment will link to', async () => {
    who.user = userOf('new@example.com');
    await checkout(get('/api/billing/checkout'));
    await send('subscription.active', sub({ email: 'new@example.com' }));
    expect((await planFor('new@example.com')).plan).toBe('pro');
  });

  it('sends anyone who could still be charged to the portal instead of a second subscription', async () => {
    await send('subscription.active', sub());
    for (const status of ['active', 'past_due', 'on_hold', 'paused'] as const) {
      await send('subscription.updated', sub({ status }));
      expect(to(await checkout(get('/api/billing/checkout')))).toBe('https://flow.test/api/billing/portal');
    }
    await send('subscription.cancelled', sub({ status: 'cancelled' }));
    expect(to(await checkout(get('/api/billing/checkout')))).toContain('/session/');
  });

  it('asks for sign-in first, and explains when Dodo is down', async () => {
    dodo.down = true;
    expect(to(await checkout(get('/api/billing/checkout')))).toContain('/pricing?billing=error');
    who.user = null;
    expect(to(await checkout(get('/api/billing/checkout?plan=yearly')))).toContain('/pricing?signin=yearly');
  });

  it('turns Pro on when the buyer returns, without waiting for the webhook', async () => {
    sub();
    expect(to(await back(get('/api/billing/return?subscription_id=sub_1&status=active')))).toContain('billing=success');
    expect((await plan()).plan).toBe('pro');
  });

  it('never believes the return address', async () => {
    sub({ status: 'failed' });
    expect(to(await back(get('/api/billing/return?subscription_id=sub_1&status=active')))).toContain('billing=failed');
    sub({ subscription_id: 'sub_2', email: 'bob@example.com' });
    expect(to(await back(get('/api/billing/return?subscription_id=sub_2&status=active')))).toContain('billing=pending');
    expect(to(await back(get('/api/billing/return?subscription_id=../customers&status=active')))).toContain('billing=pending');
    sub({ status: 'pending' });
    expect(to(await back(get('/api/billing/return?subscription_id=sub_1&status=failed')))).toContain('billing=failed');
    expect((await plan()).plan).toBe('free');
  });

  it('opens the portal only for someone’s own subscription', async () => {
    await send('subscription.active', sub());
    expect(to(await portal(get('/api/billing/portal')))).toBe('https://test.customer.dodopayments.com/cus_1');
    who.user = userOf('bob@example.com');
    expect(to(await portal(get('/api/billing/portal')))).toBe('https://flow.test/pricing');
  });
});

describe('upkeep', () => {
  it('resyncs every page', async () => {
    for (let i = 0; i < 5; i++) sub({ subscription_id: `sub_${i}`, email: `p${i}@example.com` });
    expect(await resyncSubscriptions()).toBe(5);
    expect(await sql('SELECT 1 FROM subscriptions')).toHaveLength(5);
  });

  it('ends a subscription now, and treats an already ended one as done', async () => {
    await send('subscription.active', sub());
    await cancelNow('sub_1');
    expect((await plan()).plan).toBe('free');
    await cancelNow('sub_1');
    dodo.down = true;
    await expect(cancelNow('sub_1')).rejects.toThrow();
  });

  it('won’t delete an account that is paying, and closes a dormant subscription before deleting', async () => {
    await send('subscription.active', sub());
    expect((await deleteAccount()).status).toBe(409);
    await send('subscription.paused', sub({ status: 'paused' }));
    dodo.down = true;
    expect((await deleteAccount()).status).toBe(502);
    expect(await sql('SELECT 1 FROM accounts')).toHaveLength(1);
    dodo.down = false;
    expect((await deleteAccount()).status).toBe(200);
    expect(dodo.subs.get('sub_1')!.status).toBe('cancelled');
    expect(await sql('SELECT 1 FROM accounts')).toHaveLength(0);
  });

  it('shows Dodo’s prices, and the configured ones when a product doesn’t fit', async () => {
    const price = { type: 'recurring_price', currency: 'USD', price: 899, payment_frequency_count: 1, payment_frequency_interval: 'Month' };
    dodo.products = { pdt_m: price, pdt_y: { ...price, price: 10000, discount_bps: 1250, payment_frequency_interval: 'Year' } };
    expect(await currentPrices()).toEqual({ monthly: 8.99, yearly: 87.5 });
    dodo.products = { pdt_m: { ...price, currency: 'INR' } }; // and no yearly product at all
    expect(await currentPrices()).toEqual({ monthly: 6.99, yearly: 59.99 });
  });
});
