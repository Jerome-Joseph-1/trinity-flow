import { startLiveServer } from './node';

// `node live/serve.ts` (Node 22.18+ runs TypeScript directly). Reads LIVE_SECRET and PORT.
const secret = process.env.LIVE_SECRET;
if (!secret || secret.length < 32) { console.error('Set LIVE_SECRET (at least 32 characters, e.g. openssl rand -hex 32).'); process.exit(1); }
startLiveServer({ port: Number(process.env.PORT || 8787), secret }).then(({ port }) => console.log(`Live relay on port ${port}`));
