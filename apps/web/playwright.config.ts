import { defineConfig } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const chromium = '/opt/pw-browsers/chromium';
const port = 3100;

// Disposable local database (Supabase shim + migrations) for the e2e tests. The config is read by the runner and by the workers:
// the env var prevents starting Postgres more than once.
if (!process.env['E2E_DATABASE_URL']) {
  const output = execFileSync(resolve(root, 'scripts/pg-temp.sh'), ['start'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  process.env['E2E_PG_DIR'] = /^DIRECTORY=(.*)$/m.exec(output)?.[1] ?? '';
  process.env['E2E_DATABASE_URL'] = /^DATABASE_URL_TESTE=(.*)$/m.exec(output)?.[1] ?? '';
}
process.env['E2E_JWT_SECRET'] = 'segredo-de-e2e-com-mais-de-32-caracteres-xxxxx';
process.env['E2E_SUPABASE_URL'] = 'https://projeto-de-teste.supabase.co';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  workers: 1,
  globalTeardown: './e2e/teardown.ts',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'off',
    launchOptions: existsSync(chromium) ? { executablePath: chromium } : {},
  },
  // The second server has the clock of docs/redesign/brief.md, to check the screens against the approved numbers.
  webServer: [[port, '2027-01-05T15:00:00Z'], [3101, '2027-01-13T15:00:00Z']].map(([serverPort, clock]) => ({
    command: `pnpm exec next start -p ${serverPort}`,
    port: Number(serverPort),
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'chave-publica-de-teste',
      NEXT_PUBLIC_SUPABASE_URL: process.env['E2E_SUPABASE_URL'] as string,
      SUPABASE_JWT_SECRET: process.env['E2E_JWT_SECRET'] as string,
      DATABASE_URL: process.env['E2E_DATABASE_URL'] as string,
      DAPE_RELOGIO_FIXO: String(clock),
    },
  })),
});
