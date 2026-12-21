import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export default function teardown(): void {
  const dir = process.env['E2E_PG_DIR'];
  if (!dir) return;
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
  execFileSync(resolve(root, 'scripts/pg-temp.sh'), ['stop', dir], { stdio: 'ignore' });
}
