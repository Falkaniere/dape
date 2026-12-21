import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const fileCore = resolve(root, 'packages/core/src/example.ts');

async function errors(code: string): Promise<number> {
  const eslint = new ESLint({ cwd: root });
  const [result] = await eslint.lintText(code, { filePath: fileCore });
  return result?.errorCount ?? 0;
}

describe('core purity lint', () => {
  it('rejeita Date.now()', async () => {
    expect(await errors('export const x = Date.now();')).toBeGreaterThan(0);
  });
  it('rejeita new Date()', async () => {
    expect(await errors('export const x = new Date();')).toBeGreaterThan(0);
  });
  it('rejeita Math.random()', async () => {
    expect(await errors('export const x = Math.random();')).toBeGreaterThan(0);
  });
  it("rejects an import of 'node:fs'", async () => {
    expect(await errors("import { readFile } from 'node:fs';\nexport const f = readFile;")).toBeGreaterThan(0);
  });
  it('accepts pure code', async () => {
    expect(await errors('export const a = 1 + 1;')).toBe(0);
  });
});
