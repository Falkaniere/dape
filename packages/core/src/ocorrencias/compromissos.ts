import { ajustarParaDiaUtil } from '../calendario/dia-util.js';
import { competenciaDe, ultimoDiaValido } from '../calendario/datas.js';
import type { Centavos, Competencia, DataCivil } from '../tipos/marcas.js';

export interface Compromisso {
  id: string;
  descricao: string;
  valor: Centavos;
  recorrencia: 'mensal' | 'anual' | 'unica';
  diaVencimento: number;
  mesVencimento: number | null;
  inicio: DataCivil;
  fim: DataCivil | null;
}

export interface PagamentoCompromisso {
  compromissoId: string;
  competencia: Competencia;
}

function ocorreNoMes(c: Compromisso, comp: Competencia): boolean {
  switch (c.recorrencia) {
    case 'mensal':
      return true;
    case 'anual':
      return c.mesVencimento !== null && Number(comp.slice(5, 7)) === c.mesVencimento;
    case 'unica':
      return comp === competenciaDe(c.inicio);
  }
}

/**
 * Ocorrência de um compromisso numa competência. As ocorrências não são gravadas: o core as gera.
 * A data nominal (dia de vencimento, limitado ao fim do mês) precisa cair dentro de [inicio, fim];
 * o vencimento efetivo avança para o próximo dia útil. `paga` vem dos pagamentos registrados.
 */
export function ocorrenciaCompromisso(
  c: Compromisso,
  comp: Competencia,
  pagos: readonly PagamentoCompromisso[],
  feriados: ReadonlySet<DataCivil>,
): { vence: DataCivil; valor: Centavos; paga: boolean } | null {
  if (!ocorreNoMes(c, comp)) return null;
  const nominal = ultimoDiaValido(comp, c.diaVencimento);
  if (nominal < c.inicio || (c.fim !== null && nominal > c.fim)) return null;
  const paga = pagos.some((p) => p.compromissoId === c.id && p.competencia === comp);
  return { vence: ajustarParaDiaUtil(nominal, feriados), valor: c.valor, paga };
}
