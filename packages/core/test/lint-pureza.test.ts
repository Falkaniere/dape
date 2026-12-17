import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const arquivoDoCore = resolve(raiz, 'packages/core/src/exemplo.ts');

async function erros(codigo: string): Promise<number> {
  const eslint = new ESLint({ cwd: raiz });
  const [resultado] = await eslint.lintText(codigo, { filePath: arquivoDoCore });
  return resultado?.errorCount ?? 0;
}

describe('lint de pureza do core', () => {
  it('rejeita Date.now()', async () => {
    expect(await erros('export const x = Date.now();')).toBeGreaterThan(0);
  });
  it('rejeita new Date()', async () => {
    expect(await erros('export const x = new Date();')).toBeGreaterThan(0);
  });
  it('rejeita Math.random()', async () => {
    expect(await erros('export const x = Math.random();')).toBeGreaterThan(0);
  });
  it("rejeita import de 'node:fs'", async () => {
    expect(await erros("import { readFile } from 'node:fs';\nexport const f = readFile;")).toBeGreaterThan(0);
  });
  it('aceita código puro', async () => {
    expect(await erros('export const a = 1 + 1;')).toBe(0);
  });
});
