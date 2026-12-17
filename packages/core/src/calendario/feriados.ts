import { somarDias } from './datas.js';
import { dataCivil } from '../tipos/marcas.js';
import type { DataCivil } from '../tipos/marcas.js';

/**
 * Feriados do calendário bancário nacional (calculados). Feriados estaduais e municipais ficam de fora.
 * Lista: 01/01, Carnaval (segunda e terça), Sexta-feira Santa, 21/04, 01/05, Corpus Christi,
 * 07/09, 12/10, 02/11, 15/11, 20/11 e 25/12.
 */

function dois(n: number): string {
  return String(n).padStart(2, '0');
}

/** Algoritmo de Meeus/Jones/Butcher (calendário gregoriano). */
export function pascoa(ano: number): DataCivil {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return dataCivil(`${String(ano).padStart(4, '0')}-${dois(mes)}-${dois(dia)}`);
}

export function feriadosBancariosNacionais(ano: number): ReadonlySet<DataCivil> {
  const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
  const p = pascoa(ano);
  const moveis = [-48, -47, -2, 60].map((dias) => somarDias(p, dias));
  return new Set<DataCivil>([...fixos.map((md) => dataCivil(`${String(ano).padStart(4, '0')}-${md}`)), ...moveis]);
}
