import { describe, expect, it } from 'vitest';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

async function violacoes(arquivo: string, codigo: string): Promise<string[]> {
  const eslint = new ESLint({ cwd: raiz });
  const [r] = await eslint.lintText(codigo, { filePath: resolve(raiz, arquivo) });
  return (r?.messages ?? []).filter((m) => m.ruleId === 'no-restricted-imports').map((m) => m.message);
}

const IMPORTA = "import { lerConfiguracaoServiceRole } from '@/server/privilegiado/cliente-service-role';\nexport const x = lerConfiguracaoServiceRole;\n";

describe('service_role só no expurgo e na exclusão de conta', () => {
  it('qualquer outro módulo que importe o cliente de serviço falha no lint', async () => {
    for (const arquivo of ['apps/web/src/server/casos-de-uso/qualquer.ts', 'apps/web/src/app/api/lancamentos/route.ts', 'apps/web/src/componentes/x.tsx', 'apps/web/src/server/composicao.ts']) {
      expect(await violacoes(arquivo, IMPORTA), arquivo).not.toEqual([]);
    }
  });

  it('import relativo também é barrado', async () => {
    expect(await violacoes('apps/web/src/server/casos-de-uso/outro.ts', "import { x } from '../privilegiado/composicao';\nexport { x };\n")).not.toEqual([]);
  });

  it('o diretório privilegiado, a rota de expurgo e a de exclusão de conta podem importá-lo', async () => {
    for (const arquivo of ['apps/web/src/server/privilegiado/composicao.ts', 'apps/web/src/app/api/tarefas/expurgo/route.ts', 'apps/web/src/app/api/conta/excluir/route.ts']) {
      expect(await violacoes(arquivo, IMPORTA), arquivo).toEqual([]);
    }
  });
});
