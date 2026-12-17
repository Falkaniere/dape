import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

async function erros(codigo: string, arquivo: string): Promise<number> {
  const [r] = await new ESLint({ cwd: raiz }).lintText(codigo, { filePath: resolve(raiz, arquivo) });
  return r?.errorCount ?? 0;
}

describe('regra no-console no servidor', () => {
  it('console.log em src/server é erro', async () => {
    expect(await erros('export const f = () => console.log(1);', 'apps/web/src/server/infra/x.ts')).toBeGreaterThan(0);
  });
  it('fora do servidor não se aplica', async () => {
    expect(await erros('export const f = () => console.log(1);', 'apps/web/src/componentes/x.ts')).toBe(0);
  });
});
