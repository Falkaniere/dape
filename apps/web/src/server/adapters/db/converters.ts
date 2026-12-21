import { cents, referenceMonth, civilDate, ppm } from '@dape/core';
import type { Cents, ReferenceMonth, CivilDate, Ppm } from '@dape/core';

/** Database conversions (bigint, date, integer) to the core's branded types, with a safe-integer check. */

export function toCents(amount: bigint): Cents {
  if (amount > BigInt(Number.MAX_SAFE_INTEGER) || amount < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new Error('Valor em centavos fora do intervalo de inteiro seguro');
  }
  return cents(Number(amount));
}

export function toCentsOrNull(amount: bigint | null): Cents | null {
  return amount === null ? null : toCents(amount);
}

export function toDate(amount: string): CivilDate {
  return civilDate(amount);
}

export function toDateOrNull(amount: string | null): CivilDate | null {
  return amount === null ? null : civilDate(amount);
}

/** `date` on day 1 ('2027-03-01') → reference month '2027-03'. */
export function toReferenceMonth(amount: string): ReferenceMonth {
  return referenceMonth(amount.slice(0, 7));
}

export function toReferenceMonthOrNull(amount: string | null): ReferenceMonth | null {
  return amount === null ? null : toReferenceMonth(amount);
}

export function toPpmOrNull(amount: number | null): Ppm | null {
  return amount === null ? null : ppm(amount);
}
