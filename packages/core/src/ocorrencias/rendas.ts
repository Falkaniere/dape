import { competenciaDe, ultimoDia, ultimoDiaValido } from '../calendario/datas.js';
import { centavos } from '../tipos/marcas.js';
import type { Centavos, Competencia, DataCivil } from '../tipos/marcas.js';

export interface Renda {
  id: string;
  tipo: 'fixa' | 'pontual' | 'variavel';
  valor: Centavos | null;
  piso: Centavos | null;
  dia: number | null;
  competencia: Competencia | null;
  inicio: DataCivil;
  fim: DataCivil | null;
}

export interface Recebimento {
  rendaId: string;
  competencia: Competencia;
  valor: Centavos;
  data: DataCivil;
}

export interface RendaDoMes {
  valor: Centavos;
  data: DataCivil;
  fonte: 'confirmada' | 'piso' | 'recebida';
  divergencia: Centavos | null;
}

function ativaNoMes(r: Renda, comp: Competencia): boolean {
  if (comp < competenciaDe(r.inicio)) return false;
  if (r.fim !== null && comp > competenciaDe(r.fim)) return false;
  return r.tipo !== 'pontual' || r.competencia === comp;
}

/** Valor e fonte esperados no mês, sem recebimento. Renda não confirmada nunca entra (variável só pelo piso). */
function esperado(r: Renda): { valor: Centavos; fonte: 'confirmada' | 'piso' } | null {
  if (r.tipo === 'variavel') return r.piso === null ? null : { valor: r.piso, fonte: 'piso' };
  return r.valor === null ? null : { valor: r.valor, fonte: 'confirmada' };
}

/**
 * Renda de uma competência.
 * - fixa: o valor declarado, ou o recebido (com `divergencia` = recebido − declarado, null se igual);
 * - pontual: só na competência registrada;
 * - variável: o piso (0 não muda nada), ou o que de fato foi recebido.
 * Sem `dia`, a entrada considera o último dia do mês (conservador para o caixa).
 */
export function rendaDoMes(r: Renda, comp: Competencia, recebimentos: readonly Recebimento[]): RendaDoMes | null {
  if (!ativaNoMes(r, comp)) return null;
  const previsto = esperado(r);
  if (previsto === null) return null;

  const recebido = recebimentos.find((x) => x.rendaId === r.id && x.competencia === comp);
  if (recebido) {
    const diferenca = recebido.valor - previsto.valor;
    return {
      valor: recebido.valor,
      data: recebido.data,
      fonte: 'recebida',
      divergencia: diferenca === 0 ? null : centavos(diferenca),
    };
  }
  const data = r.dia === null ? ultimoDia(comp) : ultimoDiaValido(comp, r.dia);
  return { valor: previsto.valor, data, fonte: previsto.fonte, divergencia: null };
}
