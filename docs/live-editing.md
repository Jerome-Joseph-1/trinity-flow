# Invite and live editing

The owner of a board can invite up to three people by email, each with **Can edit** or **Can view**. The invite
link opens the board only for those addresses, after they sign in with Google with that address; anyone else is
told they need an invite. Invites need Google sign-in, so they are not available in single-user mode.

## How boards are saved

A board is a [Yjs](https://yjs.dev) document. Each card and connector is its own entry, and each field of a card
merges on its own, so two people changing different things never overwrite each other. When two people change the
same field at the same moment, the last change wins.

Saving and loading use the same exchange, `POST /api/projects/<id>/sync`: the browser sends what it has and what it
has changed, and the server answers with whatever the browser is missing. A save sends only what changed: moving one
card on a 10,000-card board is under 100 bytes. The server keeps the document (`projects.doc`) and a JSON copy
(`projects.data`) for export, previews and search. Boards saved before this change are converted the first time
they are opened.

Without the live service, everything still works: changes are saved as above and everyone sees them on reload.

## The live service

The live service passes changes and cursors between the people on a board while they have it open. It keeps
nothing: the database stays the only copy, and the service only forwards messages between people allowed on the
board. The app gives each person a ticket for five minutes, signed with `LIVE_SECRET`; viewers' changes are dropped
by the service, and every cursor carries the name the ticket names. When the owner removes someone or changes their
access, the app tells the service, which disconnects them straight away.

The same code runs in two places:

| | Where | How |
|---|---|---|
| Hosted | Cloudflare Durable Objects (one per board) | `live/worker.ts`, deployed with Wrangler |
| Self-hosted | A small Node service | `live/serve.ts`, the `live` service in `docker-compose.yml` |

### Settings

| Variable | Purpose |
|---|---|
| `LIVE_URL` | The address browsers connect to, e.g. `wss://live.example.com`. Empty turns live editing off. |
| `LIVE_SECRET` | Shared by the app and the service. Generate one with `openssl rand -hex 32`. |
| `LIVE_INTERNAL_URL` | Optional: how the app reaches the service to disconnect people, when that differs from `LIVE_URL` (Docker sets `http://live:8787`). |

### Cloudflare (with the app on Vercel or anywhere else)

The app stays where it is; only the relay runs on Cloudflare. The free Workers plan is enough for small teams.

1. In the repository: `npm install`, then `npx wrangler login`.
2. Make a secret with `openssl rand -hex 32`.
3. Deploy the relay: `npx wrangler deploy -c live/wrangler.toml`. The first time, Cloudflare may ask you to choose a
   `workers.dev` subdomain. It prints the address, e.g. `https://askedin-flow-live.<subdomain>.workers.dev`.
4. Give it the secret: `npx wrangler secret put LIVE_SECRET -c live/wrangler.toml`. Until then it turns everyone away.
5. Check it: `https://askedin-flow-live.<subdomain>.workers.dev/rooms/test` should answer "Expected a WebSocket".
6. Set the app's environment (on Vercel: *Project › Settings › Environment Variables*):
   `LIVE_URL=wss://askedin-flow-live.<subdomain>.workers.dev` (`wss://`, not `https://`) and `LIVE_SECRET` with the
   same value. Leave `LIVE_INTERNAL_URL` empty.
7. Redeploy the app: Vercel applies new variables only to new deployments.

For a custom domain such as `live.example.com`, add it to the worker (*Workers › the worker › Settings › Domains &
Routes*; the domain must be on Cloudflare) and use it in `LIVE_URL`. Rooms hibernate while nobody is typing, so an
open board with no activity costs almost nothing.

**Upgrading a running service:** the database upgrades itself on the first request of the new version, and boards
convert the first time they're opened. Back up the database first. A preview deployment must use a database of its
own (for example a Neon branch): it would upgrade whichever database it opens, and the previous version must not keep
saving to an upgraded one.

### Self-hosted

Add `LIVE_SECRET` and `LIVE_URL` to `.env`, then start the app with the `live` profile as well:
`docker compose --profile app --profile live up -d --build` also starts the live service on port 8787. Browsers connect to it directly, so put it behind your HTTPS proxy and
set `LIVE_URL` to that address with `wss://` (or `ws://localhost:8787` on your own machine). For development without
Docker: `LIVE_SECRET=… npm run live`.

## Storage

Images that people add to a shared board count against the owner's storage, because they belong to the board.
*Make a copy* creates a board of your own with your own copies of its images, counted against your storage.

## Emails

Invite emails go through a `Mailer` (`lib/mailer.ts`). Sending is off for now: the owner copies the invite link
and shares it themselves. To send emails, implement `Mailer` for your provider and return it from `mailer()`.

## Tests

```sh
npm test            # unit, database (needs PostgreSQL, see below) and live service tests on Node and on workerd
npm run test:e2e    # two and three people in real browsers: invites, roles, live edits and cursors
```

The database tests use `TEST_DATABASE_URL` (default `postgresql://flow@127.0.0.1:5433/flow_test`), and the browser
tests create a database of their own on the same server. Set `SKIP_WORKERD=1` to run the live service tests on Node
only. CI runs everything on each pull request (`.github/workflows/test.yml`).
