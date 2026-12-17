import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

/** Testes de integração: sobem um Postgres descartável com o shim do Supabase e as migrations (scripts/pg-temp.sh). */
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    name: '@dape/web-integracao',
    include: ['test/**/*.int.test.ts'],
    globalSetup: ['./test/integracao/pg-global-setup.ts'],
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
