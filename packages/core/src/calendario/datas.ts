import { competencia, dataCivil } from '../tipos/marcas.js';
import type { Competencia, DataCivil } from '../tipos/marcas.js';

/** Aritmética de calendário civil, sem `Date` (algoritmos days_from_civil / civil_from_days de H. Hinnant). */

function pad(n: number, largura: number): string {
  return String(n).padStart(largura, '0');
}

function partes(d: DataCivil): { ano: number; mes: number; dia: number } {
  return { ano: Number(d.slice(0, 4)), mes: Number(d.slice(5, 7)), dia: Number(d.slice(8, 10)) };
}

function ehBissexto(ano: number): boolean {
  return (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
}

/** Dias desde 1970-01-01. */
export function paraDiasEpoch(d: DataCivil): number {
  const { ano, mes, dia } = partes(d);
  const y = mes <= 2 ? ano - 1 : ano;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (mes + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + dia - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function deDiasEpoch(n: number): DataCivil {
  const z = n + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const dia = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const mes = mp < 10 ? mp + 3 : mp - 9;
  const ano = yoe + era * 400 + (mes <= 2 ? 1 : 0);
  return dataCivil(`${pad(ano, 4)}-${pad(mes, 2)}-${pad(dia, 2)}`);
}

export function somarDias(d: DataCivil, n: number): DataCivil {
  return deDiasEpoch(paraDiasEpoch(d) + n);
}

export function compararDatas(a: DataCivil, b: DataCivil): -1 | 0 | 1 {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** 0 = domingo. 1970-01-01 foi quinta (4). */
export function diaDaSemana(d: DataCivil): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  const r = (((paraDiasEpoch(d) + 4) % 7) + 7) % 7;
  return r as 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

export function competenciaDe(d: DataCivil): Competencia {
  return competencia(d.slice(0, 7));
}

export function somarMeses(c: Competencia, n: number): Competencia {
  const indice = Number(c.slice(0, 4)) * 12 + (Number(c.slice(5, 7)) - 1) + n;
  const ano = Math.floor(indice / 12);
  const mes = indice - ano * 12 + 1;
  return competencia(`${pad(ano, 4)}-${pad(mes, 2)}`);
}

export function diasNoMes(c: Competencia): number {
  const ano = Number(c.slice(0, 4));
  const mes = Number(c.slice(5, 7));
  if (mes === 2) return ehBissexto(ano) ? 29 : 28;
  return [4, 6, 9, 11].includes(mes) ? 30 : 31;
}

export function primeiroDia(c: Competencia): DataCivil {
  return dataCivil(`${c}-01`);
}

export function ultimoDia(c: Competencia): DataCivil {
  return dataCivil(`${c}-${pad(diasNoMes(c), 2)}`);
}

/** Dia 1..31, limitado ao fim do mês (30 em fevereiro vira 28/29). */
export function ultimoDiaValido(c: Competencia, dia: number): DataCivil {
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) throw new Error(`Dia inválido: ${String(dia)}`);
  return dataCivil(`${c}-${pad(Math.min(dia, diasNoMes(c)), 2)}`);
}

/** Dias do mês de `hoje` que faltam, contando hoje. */
export function diasRestantesNoMes(hoje: DataCivil): number {
  return diasNoMes(competenciaDe(hoje)) - partes(hoje).dia + 1;
}
