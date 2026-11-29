# Running a paid hosted service (optional)

Self-hosted copies don't need any of this. Payments, the public site and pricing exist for running Askedin Flow as a hosted service where people pay for more storage. Features are never behind payment.

## Payments with Polar

[Polar](https://polar.sh) acts as merchant of record: it runs checkout, tax, invoices, refunds and the customer portal. The app only mirrors subscription state to decide each account's storage limit.

1. Create two recurring products in Polar (monthly and yearly) and set `POLAR_PRODUCT_MONTHLY` and `POLAR_PRODUCT_YEARLY` to their IDs. The pricing page reads the live prices from Polar.
2. Create an organisation access token with the products, checkouts, customer sessions and subscriptions scopes: `POLAR_ACCESS_TOKEN`.
3. Add a webhook to `<your URL>/api/billing/webhook` for the `subscription.*` events and set `POLAR_WEBHOOK_SECRET` to its secret. The endpoint returns 404 until billing is fully configured, so unsigned or forged events are never processed.
4. Use `POLAR_SERVER=sandbox` while testing.

Also set `SELF_HOSTED=false`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `PRO_STORAGE_LIMIT_GB`, and optionally `NEXT_PUBLIC_LAUNCH_UNTIL` (the date until which launch prices are shown).

**How plans are decided** (`lib/billing.ts`): an account is Pro while it has an active or trialing subscription, for 14 days after a failed payment, or while an admin grant runs. Subscriptions are matched to accounts by the `external_customer_id` set at checkout from the signed-in session, never from anything the browser sends. Webhook processing is idempotent and order-safe: an older event never overwrites newer state.

## Nightly job

`GET /api/cron` with `Authorization: Bearer $CRON_SECRET` (at least 16 characters) re-syncs every subscription from Polar in case a webhook was missed, removes abandoned uploads and unused images, and prunes webhook logs older than 90 days. On Vercel, `vercel.json` schedules it and sends the secret automatically. Elsewhere, call it daily from any scheduler.

## Admin

The account set in `ADMIN_EMAIL` can open `/admin`; for everyone else it doesn't exist (404). It shows subscriptions, failed webhooks, the largest accounts and an audit log of every admin action, and can resync from Polar, grant or revoke Pro for a number of days, cancel, uncancel or revoke a subscription in Polar, and link a payment made with a different email. Refunds and disputes are handled in Polar's dashboard.
