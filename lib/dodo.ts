import { createHmac, timingSafeEqual } from 'node:crypto';

// The few Dodo Payments calls this app makes, over their REST API. Field names follow the official SDK's types
// (github.com/dodopayments/dodopayments-typescript). Server-side only: the API key can move money.
export const dodoEnvironment = () => (process.env.DODO_PAYMENTS_ENVIRONMENT === 'test_mode' ? 'test_mode' : 'live_mode');
const baseUrl = () => (dodoEnvironment() === 'test_mode' ? 'https://test.dodopayments.com' : 'https://live.dodopayments.com');

export type DodoSubscription = {
  subscription_id: string;
  status: 'pending' | 'active' | 'on_hold' | 'paused' | 'cancelled' | 'failed' | 'expired' | 'past_due';
  product_id: string; recurring_pre_tax_amount: number; currency: string; payment_frequency_interval: 'Day' | 'Week' | 'Month' | 'Year';
  next_billing_date: string; cancel_at_next_billing_date: boolean; cancelled_at?: string | null; created_at: string;
  customer: { customer_id: string; email: string };
};
export type DodoProduct = {
  price: { type: string; currency: string; price?: number; discount?: number; discount_bps?: number | null; payment_frequency_count?: number; payment_frequency_interval?: string };
};

export class DodoError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function call<T>(method: 'GET' | 'POST' | 'PATCH', path: string, { body, revalidate }: { body?: unknown; revalidate?: number } = {}): Promise<T> {
  const res = await fetch(baseUrl() + path, {
    method,
    headers: { Authorization: `Bearer ${process.env.DODO_PAYMENTS_API_KEY}`, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000), // well inside the 30 s Dodo waits for a webhook response
    ...(revalidate === undefined ? { cache: 'no-store' as const } : { next: { revalidate } }),
  });
  if (!res.ok) throw new DodoError(res.status, `Dodo ${method} ${path.split('?')[0]} failed: ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`);
  return res.json() as Promise<T>;
}
const id = encodeURIComponent;

export const getSubscription = (sub: string) => call<DodoSubscription>('GET', `/subscriptions/${id(sub)}`);
export const updateSubscription = (sub: string, body: Record<string, unknown>) => call<DodoSubscription>('PATCH', `/subscriptions/${id(sub)}`, { body });
export const getProduct = (product: string) => call<DodoProduct>('GET', `/products/${id(product)}`, { revalidate: 3600 });
/** One page, oldest first, so subscriptions created while paging land at the end instead of shifting pages. Pages start at 0. */
export const listSubscriptions = (page: number) =>
  call<{ items: DodoSubscription[] }>('GET', `/subscriptions?page_size=100&page_number=${page}&sort_by=created_at&sort_order=asc`).then((r) => r.items);

export async function createCheckout(o: { product: string; email: string; name?: string; returnUrl: string; cancelUrl: string }) {
  const { checkout_url } = await call<{ checkout_url?: string | null }>('POST', '/checkouts', { body: {
    product_cart: [{ product_id: o.product, quantity: 1 }],
    customer: { email: o.email, ...(o.name && { name: o.name }) },
    // The email is how a payment finds its account, so it can't be changed at checkout.
    feature_flags: { allow_customer_editing_email: false },
    return_url: o.returnUrl, cancel_url: o.cancelUrl,
  } });
  if (!checkout_url) throw new Error('Dodo returned no checkout URL');
  return checkout_url;
}

export const createPortal = (customer: string, returnUrl: string) =>
  call<{ link: string }>('POST', `/customers/${id(customer)}/customer-portal/session?${new URLSearchParams({ return_url: returnUrl })}`).then((r) => r.link);

const keyBytes = (secret: string) => Buffer.from(secret.trim().replace(/^whsec_/, ''), 'base64');
/** A missing or cut-off secret must never verify anything: an empty key would let anyone sign events. */
export const webhookSecretOk = (secret: string | undefined): secret is string => !!secret && keyBytes(secret).length >= 16;

/** Standard Webhooks (standardwebhooks.com): HMAC-SHA256 over `id.timestamp.body`, within five minutes, any listed v1 signature. */
export function verifyWebhook(body: Buffer, headers: Headers, secret: string, now = Date.now()) {
  const msgId = headers.get('webhook-id'), timestamp = headers.get('webhook-timestamp'), signatures = headers.get('webhook-signature');
  if (!msgId || !timestamp || !signatures || !/^\d+$/.test(timestamp) || !webhookSecretOk(secret)) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac('sha256', keyBytes(secret)).update(`${msgId}.${timestamp}.`).update(body).digest();
  return signatures.split(' ').some((s) => {
    if (!s.startsWith('v1,')) return false;
    const given = Buffer.from(s.slice(3), 'base64');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
