import { diaDaSemana, somarDias } from './datas.js';
import type { DataCivil } from '../tipos/marcas.js';

/** Sábado, domingo e feriados avançam para o próximo dia útil (nunca recuam). */
export function ajustarParaDiaUtil(d: DataCivil, feriados: ReadonlySet<DataCivil>): DataCivil {
  let atual = d;
  for (;;) {
    const dow = diaDaSemana(atual);
    if (dow !== 0 && dow !== 6 && !feriados.has(atual)) return atual;
    atual = somarDias(atual, 1);
  }
}
