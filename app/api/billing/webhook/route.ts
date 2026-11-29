import { Webhooks } from '@polar-sh/nextjs';
import { billingEnabled, saveSubscription } from '@/lib/billing';
import { db } from '@/lib/server';

// Signature-checked by the adapter. Every event is logged; a failure returns 500 so Polar retries,
// and the nightly resync repairs anything that still slipped through.
const handler = Webhooks({
  webhookSecret: process.env.POLAR_WEBHOOK_SECRET ?? '',
  onPayload: async (payload) => {
    const pool = await db();
    const data = (payload as { data?: { id?: string } }).data;
    const { rows } = await pool.query('INSERT INTO webhook_events (type, ref, payload) VALUES ($1, $2, $3) RETURNING id', [payload.type, data?.id ?? null, JSON.stringify(payload)]);
    try {
      if (payload.type.startsWith('subscription.')) await saveSubscription(payload.data as Parameters<typeof saveSubscription>[0]);
    } catch (error) {
      await pool.query('UPDATE webhook_events SET error = $1 WHERE id = $2', [String(error), rows[0].id]);
      throw error;
    }
  },
});

// Without a secret, anyone could sign events with an empty key, so the endpoint doesn't exist until billing is fully set up.
export function POST(req: import('next/server').NextRequest) {
  if (!billingEnabled() || (process.env.POLAR_WEBHOOK_SECRET ?? '').length < 16) return new Response('Not found', { status: 404 });
  return handler(req);
}
