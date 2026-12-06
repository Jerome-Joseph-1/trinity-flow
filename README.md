# Askedin Flow

A visual research board for independent researchers. Collect people, organisations, events, claims, sources, documents and images as cards, arrange them freely, and connect them with labelled relationships.

Free and open source under the [MIT licence](LICENSE). Every feature works on your own server.

- **Board:** cards, circles, rounded squares and pills; labelled, coloured connections; a start card the board opens on; filters by type, tag and claim status.
- **Cards:** a title, type, date and claim status (verified, alleged, hypothesis, open question), plus sections: notes (Markdown documents with a `/` block menu), checklists, points, quotes and links. Up to three sections can be shown on the card itself.
- **Views:** board, outline and image gallery; ⌘K command menu.
- **Sharing:** read-only public links that can be revoked at any time; viewers can make a copy.
- **Your data:** works without an account (stored in the browser), or with Google sign-in (stored on your server). Export everything as a zip and import it anywhere.

## Self-hosting with Docker

You need Docker with Compose. Pick how people get in:

- **Single user (no sign-in):** leave the Google settings empty (with `SELF_HOSTED=true`, the default in `.env.example`). The app opens straight away with one account and keeps everything on your server. Anyone who can reach it can use it, so run it on your own machine, a private network, or behind your own access control (a VPN or a reverse proxy with a login).
- **Google sign-in:** fill in the Google settings below. Everyone gets their own private account.

1. **Get the code and settings**

   ```sh
   git clone https://github.com/Jerome-Joseph-1/trinity-flow.git askedin-flow
   cd askedin-flow
   cp .env.example .env
   ```

2. **Fill in `.env`**

   - For Google sign-in only: `AUTH_SECRET` (a random value, e.g. from `openssl rand -base64 33`) and `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`: create an OAuth client (type *Web application*) in Google Cloud Console › APIs & Services › Credentials. Add `<your URL>/api/auth/callback/google` as an authorised redirect URI, e.g. `http://localhost:3000/api/auth/callback/google`.
   - `S3_PUBLIC_ENDPOINT`: the address browsers use to reach storage on port 8333. `http://localhost:8333` works on your own machine; on a server use its address, e.g. `http://192.168.1.20:8333` or `https://files.example.com` behind a proxy.
   - Change `POSTGRES_PASSWORD`, and change the storage secret in **both** `.env` (`S3_SECRET_ACCESS_KEY`) and `docker/s3.json`.

3. **Start it**

   ```sh
   docker compose --profile app up -d --build
   ```

   Open http://localhost:3000. The database tables and the storage bucket are created on first start.

**What runs:** the app (port 3000), PostgreSQL (only reachable from the machine itself), and [SeaweedFS](https://github.com/seaweedfs/seaweedfs) for images (port 8333; the browser uploads to it directly). Data is kept in the `db_data` and `storage_data` Docker volumes; back them up, or use *Settings › Download everything*.

**On a public server:** put the app and storage behind HTTPS (e.g. Caddy or nginx), set `S3_PUBLIC_ENDPOINT` to the storage's HTTPS address, and update the Google redirect URI to your domain.

**Live editing (optional):** with Google sign-in, an owner can invite up to three people to a board. Boards always merge everyone's changes; to see each other's edits and cursors as they happen, also run the live service: set `LIVE_URL` and `LIVE_SECRET` and add `--profile live` to the command above. See [docs/live-editing.md](docs/live-editing.md).

**Updating:** `git pull && docker compose --profile app up -d --build`. Database changes apply automatically on start.

### Settings

| Variable | Purpose |
|---|---|
| `SELF_HOSTED` | `true` opens the app at `/` instead of the public site, pricing and legal pages. Together with an empty `AUTH_GOOGLE_ID`, it turns on single-user mode. |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET` | Google sign-in with a private account per person. Leave empty for single-user mode. |
| `SINGLE_USER_NAME` | The name shown in single-user mode (default "Owner"). |
| `STORAGE_LIMIT_MB` | Optional storage cap per account in MB, counting text and images. Empty means no limit. |
| `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Any S3-compatible storage works (SeaweedFS, MinIO, Cloudflare R2, AWS S3, Backblaze B2). With an external service, drop the `storage` services from `docker-compose.yml`, and allow `PUT` with the `content-type` header from your app's origin in the bucket's CORS settings. |
| `DATABASE_URL` | Any PostgreSQL 14+ (set automatically for the bundled one). |
| `LIVE_URL`, `LIVE_SECRET`, `LIVE_INTERNAL_URL` | Optional live editing and cursors for invited people; see [docs/live-editing.md](docs/live-editing.md). |

Payments are optional and off unless configured; see [docs/hosted-service.md](docs/hosted-service.md) if you want to run a paid hosted service.

## Development

```sh
cp .env.example .env            # set AUTH_DEV_BYPASS=true to skip Google sign-in locally
docker compose up -d            # PostgreSQL + SeaweedFS
npm install
npm run dev                     # http://localhost:3000
```

With `AUTH_DEV_BYPASS=true` you're signed in as `dev@localhost`; a `dev-user` cookie holding another address signs you in as that person, to try invites with several people. The bypass only works in development: production builds ignore it.

Tests: `npm test` (unit, database and live service), `npm run test:e2e` (several people in real browsers). See [docs/live-editing.md](docs/live-editing.md#tests).

Built with Next.js, React Flow, Tiptap, Auth.js, PostgreSQL and the AWS S3 SDK. Most behaviour comes from libraries: Yjs (boards, merging, undo, live editing), zustand (state), Radix (dialogs, menus), cmdk (⌘K), react-hotkeys-hook (shortcuts), idb-keyval (browser storage), client-zip and fflate (export, import).

## How data is handled

- **Signed out:** everything stays in the browser (IndexedDB). Nothing is sent to the server.
- **Signed in:** projects are stored in PostgreSQL and images in a private bucket. Every API route checks the session and only touches that account's data, plus boards the owner has invited that address to (editing or viewing, as the owner chose; the server enforces it). Shared links are read-only, and only work while the link exists.
- **Uploads** go from the browser straight to storage through a short-lived signed link, locked to the file's type and size. The server checks the stored file's actual bytes afterwards (JPEG, PNG, WebP or GIF only) and deletes anything else. Unused images are cleaned up after a day.
- **Storage limit:** when an account is full, new images stop, but text edits keep working for another 50 MB so no one loses work mid-sentence. *Settings › Storage* lists the largest items to delete.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| ⌘K | Command menu: search cards, projects and actions |
| ⌘F | Search this board |
| N | New card · double-click the board adds one where you click |
| Enter / Esc | Open / close the side panel for the selection |
| ⌘Z, ⇧⌘Z / ⌘Y | Undo, redo |
| ⌘A, ⌘D, ⌫ | Select all, duplicate, delete |
| ⇧1, ⇧0, ⌘= / ⌘− | Fit board, zoom to 100%, zoom in / out |
| Home | Go to the start card |
| ⌘1 / ⌘2 / ⌘3 | Board / Outline / Images |
| ⌘U, ⌘V | Upload images, paste an image |

Drag on the empty board to select, Space-drag or scroll to pan, pinch or ⌘-scroll to zoom. Drag from a dot on a card's edge onto another card to connect them.

## Licence

[MIT](LICENSE)
