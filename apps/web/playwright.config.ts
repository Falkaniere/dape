import { defineConfig } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const chromium = '/opt/pw-browsers/chromium';
const porta = 3100;

// Banco local descartável (shim do Supabase + migrations) para os e2e. O config é lido pelo runner e pelos workers:
// o env var impede subir o Postgres mais de uma vez.
if (!process.env['E2E_DATABASE_URL']) {
  const saida = execFileSync(resolve(raiz, 'scripts/pg-temp.sh'), ['start'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  process.env['E2E_PG_DIR'] = /^DIRETORIO=(.*)$/m.exec(saida)?.[1] ?? '';
  process.env['E2E_DATABASE_URL'] = /^DATABASE_URL_TESTE=(.*)$/m.exec(saida)?.[1] ?? '';
}
process.env['E2E_JWT_SECRET'] = 'segredo-de-e2e-com-mais-de-32-caracteres-xxxxx';
process.env['E2E_SUPABASE_URL'] = 'https://projeto-de-teste.supabase.co';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  workers: 1,
  globalTeardown: './e2e/teardown.ts',
  use: {
    baseURL: `http://localhost:${porta}`,
    trace: 'off',
    launchOptions: existsSync(chromium) ? { executablePath: chromium } : {},
  },
  webServer: {
    command: `pnpm exec next start -p ${porta}`,
    port: porta,
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: process.env['E2E_SUPABASE_URL'] as string,
      SUPABASE_JWT_SECRET: process.env['E2E_JWT_SECRET'] as string,
      DATABASE_URL: process.env['E2E_DATABASE_URL'] as string,
      DAPE_RELOGIO_FIXO: '2027-01-05T15:00:00Z',
    },
  },
});
