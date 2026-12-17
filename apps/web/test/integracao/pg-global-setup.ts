import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
let diretorio = '';

/** Sobe um Postgres descartável (shim do Supabase + migrations) e expõe a URL em DATABASE_URL_TESTE. */
export async function setup(): Promise<void> {
  if (process.env['DATABASE_URL_TESTE']) return;
  const saida = execFileSync(resolve(raiz, 'scripts/pg-temp.sh'), ['start'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  diretorio = /^DIRETORIO=(.*)$/m.exec(saida)?.[1] ?? '';
  process.env['DATABASE_URL_TESTE'] = /^DATABASE_URL_TESTE=(.*)$/m.exec(saida)?.[1] ?? '';
}

export async function teardown(): Promise<void> {
  if (diretorio) execFileSync(resolve(raiz, 'scripts/pg-temp.sh'), ['stop', diretorio], { stdio: 'ignore' });
}
