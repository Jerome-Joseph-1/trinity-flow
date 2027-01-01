# Running a paid hosted service (optional)

Self-hosted copies don't need any of this. Payments, the public site and pricing exist for running Askedin Flow as a hosted service where people pay for more storage. Features are never behind payment.

## Payments with Dodo Payments

[Dodo Payments](https://dodopayments.com) acts as merchant of record: it runs checkout, tax, invoices, refunds and the customer portal. The app only mirrors subscription state to decide each account's storage limit.

Do this in test mode first (`DODO_PAYMENTS_ENVIRONMENT=test_mode`), then again in live mode (`live_mode`, the default when unset): API keys, products and webhooks are separate in each. Use a separate database for testing, so test subscriptions never count as real ones.

1. **Products.** Create two subscription products priced in USD, one charged every 1 month and one every 1 year. Set the *subscription period* of both to 20 years: it is how long the subscription lives in total, not the billing cycle, and a subscription ends for good when it runs out. Set `DODO_PRODUCT_MONTHLY` and `DODO_PRODUCT_YEARLY` to their IDs (`pdt_…`). The pricing page reads the live prices from Dodo. To let people switch between the two in the portal, put both in one product collection and allow subscription updates.
2. **API key.** Create one under Developer › API Keys with write access: `DODO_PAYMENTS_API_KEY`.
3. **Webhook.** Under Developer › Webhooks add `<your URL>/api/billing/webhook`, subscribe to all `subscription.*` events, and set `DODO_PAYMENTS_WEBHOOK_KEY` to its secret (`whsec_…`). Until every setting here is filled in, the endpoint returns 404 and the site doesn't sell anything.
4. **Settings › Subscriptions.** Turn **off** *Allow Immediate Cancellation* and leave *Allow Cancellation at Next Billing Date* on. The refund policy promises Pro until the end of the paid period, and an immediate cancellation ends it at once. If you set a grace period for failed renewals, have it end in *on hold*, not *cancelled*: the app itself keeps Pro on for 14 days after a failed renewal, which a cancellation would cut short.

**How payments find their account.** Checkout is opened with the account's email, which can't be changed there, and the subscription is linked to the account with that email. One that matches nobody (for example bought from a payment link) is listed in `/admin` to link by hand.

**Changing prices.** Create new products and replace the IDs. Subscriptions already stored keep their product, price and Pro.

Also set `SELF_HOSTED=false`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `PRO_STORAGE_LIMIT_GB`, and optionally `NEXT_PUBLIC_LAUNCH_UNTIL` (the date until which launch prices are shown).

**How plans are decided** (`lib/billing.ts`): an account is Pro while it has an active subscription (trials included), for 14 days after a failed renewal (`past_due` or `on_hold` in Dodo), or while an admin grant runs. A subscription whose first payment fails never counts. A webhook only says that something changed; the current state is then read from Dodo's API, so repeated, late or out-of-order events are harmless.

## Nightly job

`GET /api/cron` with `Authorization: Bearer $CRON_SECRET` (at least 16 characters) re-syncs every subscription from Dodo Payments in case a webhook was missed, removes abandoned uploads and unused images, and prunes webhook logs older than 90 days. On Vercel, `vercel.json` schedules it and sends the secret automatically. Elsewhere, call it daily from any scheduler.

## Admin

The account set in `ADMIN_EMAIL` can open `/admin`; for everyone else it doesn't exist (404). It shows subscriptions, failed webhooks, the largest accounts and an audit log of every admin action, and can resync from Dodo Payments, grant or revoke Pro for a number of days, cancel, uncancel or revoke a subscription in Dodo Payments, and link a payment made with a different email. Refunds and disputes are handled in the Dodo Payments dashboard.
