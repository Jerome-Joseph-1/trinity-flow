import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests: the real app (next dev, with the dev sign-in bypass so tests can be several people) on a
 * fresh database, and the Node live relay. TEST_DATABASE_URL names a database the tests may wipe.
 */
// A new database for every run (named once in the runner; workers inherit it), created by global-setup.ts.
process.env.E2E_DATABASE_URL ??= `postgresql://flow@127.0.0.1:5433/flow_e2e_${Date.now()}`;
const DB = process.env.E2E_DATABASE_URL;
const SECRET = 'e2e-secret-0123456789abcdef0123456789abcdef';
const PORT = 3100, LIVE_PORT = 8788;
const TMP = process.env.E2E_OUTPUT ?? `${require('node:os').tmpdir()}/askedin-flow-e2e`;

export default defineConfig({
  testDir: 'tests/e2e',
  // Outside the project: the dev server reloads the page whenever a file in the project changes.
  outputDir: TMP,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  globalSetup: './tests/e2e/global-setup.ts',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1400, height: 900 },
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: [
    {
      // Bundled outside the project, for the same reason as outputDir.
      command: `npx esbuild live/serve.ts --bundle --platform=node --format=cjs --outfile=${TMP}/live.cjs --external:bufferutil --external:utf-8-validate --log-level=warning && node ${TMP}/live.cjs`,
      env: { LIVE_SECRET: SECRET, PORT: String(LIVE_PORT) },
      url: `http://127.0.0.1:${LIVE_PORT}/health`, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 60_000,
    },
    {
      // NODE_ENV must be unset for next dev, or every page reloads in a loop.
      command: `rm -rf .next-e2e && env -u NODE_ENV NEXT_DIST_DIR=.next-e2e npx next dev --port ${PORT} --hostname 127.0.0.1`,
      env: {
        NEXT_TELEMETRY_DISABLED: '1', AUTH_DEV_BYPASS: 'true', AUTH_SECRET: 'e2e', DATABASE_URL: DB,
        LIVE_URL: `ws://127.0.0.1:${LIVE_PORT}`, LIVE_SECRET: SECRET,
        S3_ENDPOINT: 'http://127.0.0.1:9', S3_BUCKET: 'e2e', S3_REGION: 'auto', S3_ACCESS_KEY_ID: 'e2e', S3_SECRET_ACCESS_KEY: 'e2e-secret',
        NO_PROXY: '127.0.0.1,localhost',
      },
      url: `http://127.0.0.1:${PORT}/api/auth/session`, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 180_000,
    },
  ],
});
