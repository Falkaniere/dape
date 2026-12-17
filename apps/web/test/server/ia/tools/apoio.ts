import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { centavos } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { esquemaGolden } from '../../../../../../packages/core/test/golden/formato';
import type { Tx } from '@/server/portas/executor-transacional';

export const TX = {} as Tx;

const golden02 = esquemaGolden.parse(
  JSON.parse(readFileSync(resolve(__dirname, '../../../../../../packages/core/test/golden/sinteticos/02-cartao-ipva-rotativo.json'), 'utf8')),
);
const golden01 = esquemaGolden.parse(
  JSON.parse(readFileSync(resolve(__dirname, '../../../../../../packages/core/test/golden/sinteticos/01-emprestimo-boleto.json'), 'utf8')),
);

export { golden01, golden02 };

/** Repositórios que só leem; qualquer tentativa de escrita derruba o teste. */
export function dependenciasSomenteLeitura(snapshot: Snapshot, hoje = golden01.hoje) {
  const chamadas = { escritas: 0, leituras: 0 };
  const dep = {
    snapshot: {
      versaoDados: async () => 1,
      carregar: async () => (chamadas.leituras++, { snapshot, versaoDados: 1 }),
    },
    preferencias: {
      carregar: async () => ({ estrategiaSobra: 'avalanche' as const, gastoDiario: centavos(5000), dataAlvo: null }),
      salvar: async () => {
        chamadas.escritas++;
      },
    },
    relogio: { hoje: () => hoje, agora: () => new Date() },
  };
  return { dep, chamadas };
}
