import { centavos } from '../tipos/marcas.js';
import type { Centavos, Ppm } from '../tipos/marcas.js';

export interface DividaParaSobra {
  id: string;
  saldo: Centavos;
  taxa: Ppm;
  prioridade: number;
}

function porId(a: DividaParaSobra, b: DividaParaSobra): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Distribui a sobra do mês entre as dívidas, nunca além do saldo de cada uma.
 * - avalanche: maior taxa primeiro; empate pela menor prioridade, depois pelo id;
 * - ordem_manual: pela prioridade (menor primeiro), depois pelo id.
 * Devolve só as alocações > 0.
 */
export function alocarSobra(
  sobra: Centavos,
  dividas: readonly DividaParaSobra[],
  estrategia: 'avalanche' | 'ordem_manual',
): { id: string; valor: Centavos }[] {
  const ordenadas = dividas
    .filter((d) => d.saldo > 0)
    .sort((a, b) =>
      estrategia === 'avalanche'
        ? b.taxa - a.taxa || a.prioridade - b.prioridade || porId(a, b)
        : a.prioridade - b.prioridade || porId(a, b),
    );
  let restante: number = sobra;
  const alocacoes: { id: string; valor: Centavos }[] = [];
  for (const d of ordenadas) {
    if (restante <= 0) break;
    const valor = Math.min(restante, d.saldo);
    alocacoes.push({ id: d.id, valor: centavos(valor) });
    restante -= valor;
  }
  return alocacoes;
}
