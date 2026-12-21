import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
let directory = '';

/** Starts a disposable Postgres (Supabase shim + migrations) and exposes the URL in DATABASE_URL_TESTE. */
export async function setup(): Promise<void> {
  if (process.env['DATABASE_URL_TESTE']) return;
  const output = execFileSync(resolve(root, 'scripts/pg-temp.sh'), ['start'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  directory = /^DIRECTORY=(.*)$/m.exec(output)?.[1] ?? '';
  process.env['DATABASE_URL_TESTE'] = /^DATABASE_URL_TESTE=(.*)$/m.exec(output)?.[1] ?? '';
}

export async function teardown(): Promise<void> {
  if (directory) execFileSync(resolve(root, 'scripts/pg-temp.sh'), ['stop', directory], { stdio: 'ignore' });
}
