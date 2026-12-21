import { cents, period, dateCivil, ppm } from '@dape/core';
import type { Cents, Period, DateCivil, Ppm } from '@dape/core';

/** Database conversions (bigint, date, integer) to the core's branded types, with a safe-integer check. */

export function forCents(value: bigint): Cents {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new Error('Valor em centavos fora do intervalo de inteiro seguro');
  }
  return cents(Number(value));
}

export function forCentsOrNull(value: bigint | null): Cents | null {
  return value === null ? null : forCents(value);
}

export function forDate(value: string): DateCivil {
  return dateCivil(value);
}

export function forDateOrNull(value: string | null): DateCivil | null {
  return value === null ? null : dateCivil(value);
}

/** `date` on day 1 ('2027-03-01') → period '2027-03'. */
export function forPeriod(value: string): Period {
  return period(value.slice(0, 7));
}

export function forPeriodOrNull(value: string | null): Period | null {
  return value === null ? null : forPeriod(value);
}

export function forPpmOrNull(value: number | null): Ppm | null {
  return value === null ? null : ppm(value);
}
