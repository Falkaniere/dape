import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

const chromium = '/opt/pw-browsers/chromium';
const porta = 3100;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${porta}`,
    trace: 'off',
    launchOptions: existsSync(chromium) ? { executablePath: chromium } : {},
  },
  webServer: {
    command: `pnpm exec next start -p ${porta}`,
    port: porta,
    reuseExistingServer: false,
    env: { NEXT_PUBLIC_SUPABASE_URL: 'https://projeto-de-teste.supabase.co' },
  },
});
