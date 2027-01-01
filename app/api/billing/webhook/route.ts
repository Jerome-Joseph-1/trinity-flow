import { billingEnabled, syncSubscription } from '@/lib/billing';
import { verifyWebhook } from '@/lib/dodo';
import { db } from '@/lib/server';

// An event only says that a subscription changed; its current state is then read from Dodo. That makes repeated, late and
// out-of-order deliveries harmless. A failure returns 500 so Dodo retries (8 attempts over about a day), and the nightly
// resync repairs anything that still slipped through.
export async function POST(req: Request) {
  // Until billing is fully set up (secret included) the endpoint doesn't exist.
  if (!billingEnabled()) return new Response('Not found', { status: 404 });
  const body = Buffer.from(await req.arrayBuffer()); // the exact bytes are what was signed
  if (!verifyWebhook(body, req.headers, process.env.DODO_PAYMENTS_WEBHOOK_KEY!)) return new Response('Invalid signature', { status: 401 });
  let event: { type?: unknown; timestamp?: unknown; data?: Record<string, unknown> | null };
  try { event = JSON.parse(body.toString('utf8')); } catch { return new Response('Invalid JSON', { status: 400 }); }

  const type = String(event?.type ?? ''), data = event?.data ?? {};
  const text = (k: string) => (typeof data[k] === 'string' ? data[k] as string : null);
  const subscription = text('subscription_id');
  const pool = await db();
  // Logged without the customer's name, address or tax ID, which Dodo sends but this app has no use for.
  const { rows } = await pool.query('INSERT INTO webhook_events (type, ref, payload) VALUES ($1, $2, $3) RETURNING id', [type, subscription ?? text('payment_id'),
    JSON.stringify({ webhook_id: req.headers.get('webhook-id'), timestamp: event?.timestamp, status: data.status, product_id: data.product_id, payment_id: data.payment_id })]);
  try {
    if (type.startsWith('subscription.') && subscription) await syncSubscription(subscription);
  } catch (error) {
    console.error(error);
    await pool.query('UPDATE webhook_events SET error = $1 WHERE id = $2', [String(error), rows[0].id]);
    return new Response('Processing failed', { status: 500 });
  }
  return Response.json({ received: true });
}
