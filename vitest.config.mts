import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts', 'tests/relay/**/*.test.ts'],
    environment: 'node',
    // Integration tests share one database; run files one at a time.
    fileParallelism: false,
    testTimeout: 30000,
    server: { deps: { inline: ['next-auth', '@auth/core'] } },
  },
});
