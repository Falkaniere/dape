import { competenciaDe } from '../calendario/datas.js';
import type { Centavos, Competencia, DataCivil } from '../tipos/marcas.js';

export interface AReceber {
  id: string;
  valor: Centavos | null;
  dataCombinada: DataCivil | null;
  quitadoEm: DataCivil | null;
}

/** Só entra na projeção o valor a receber com valor e data combinada, ainda não quitado, no mês. */
export function aReceberDoMes(
  itens: readonly AReceber[],
  comp: Competencia,
): { id: string; valor: Centavos; data: DataCivil }[] {
  const resultado: { id: string; valor: Centavos; data: DataCivil }[] = [];
  for (const item of itens) {
    if (item.valor === null || item.dataCombinada === null || item.quitadoEm !== null) continue;
    if (competenciaDe(item.dataCombinada) !== comp) continue;
    resultado.push({ id: item.id, valor: item.valor, data: item.dataCombinada });
  }
  return resultado;
}
