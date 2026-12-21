import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

async function errors(code: string, file: string): Promise<number> {
  const [r] = await new ESLint({ cwd: root }).lintText(code, { filePath: resolve(root, file) });
  return r?.errorCount ?? 0;
}

describe('no-console rule on the server', () => {
  it('console.log in src/server is an error', async () => {
    expect(await errors('export const f = () => console.log(1);', 'apps/web/src/server/infra/x.ts')).toBeGreaterThan(0);
  });
  it('does not apply outside the server', async () => {
    expect(await errors('export const f = () => console.log(1);', 'apps/web/src/components/x.ts')).toBe(0);
  });
});
