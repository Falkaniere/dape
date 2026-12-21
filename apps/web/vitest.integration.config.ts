import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

/** Integration tests: start a disposable Postgres with the Supabase shim and the migrations (scripts/pg-temp.sh). */
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    name: '@dape/web-integration',
    include: ['test/**/*.int.test.ts'],
    globalSetup: ['./test/integration/pg-global-setup.ts'],
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
