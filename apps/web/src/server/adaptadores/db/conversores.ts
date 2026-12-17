import { centavos, competencia, dataCivil, ppm } from '@dape/core';
import type { Centavos, Competencia, DataCivil, Ppm } from '@dape/core';

/** Conversões do banco (bigint, date, integer) para os tipos com marca do core, com checagem de inteiro seguro. */

export function paraCentavos(valor: bigint): Centavos {
  if (valor > BigInt(Number.MAX_SAFE_INTEGER) || valor < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new Error('Valor em centavos fora do intervalo de inteiro seguro');
  }
  return centavos(Number(valor));
}

export function paraCentavosOuNulo(valor: bigint | null): Centavos | null {
  return valor === null ? null : paraCentavos(valor);
}

export function paraData(valor: string): DataCivil {
  return dataCivil(valor);
}

export function paraDataOuNula(valor: string | null): DataCivil | null {
  return valor === null ? null : dataCivil(valor);
}

/** `date` no dia 1 ('2027-03-01') → competência '2027-03'. */
export function paraCompetencia(valor: string): Competencia {
  return competencia(valor.slice(0, 7));
}

export function paraCompetenciaOuNula(valor: string | null): Competencia | null {
  return valor === null ? null : paraCompetencia(valor);
}

export function paraPpmOuNulo(valor: number | null): Ppm | null {
  return valor === null ? null : ppm(valor);
}
