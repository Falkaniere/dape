/**
 * Branded types of the domain. The only file authorized to do `as Cents` etc.:
 * all the rest of the code goes through the constructors below.
 */
declare const brand: unique symbol;
type Brand<T, M extends string> = T & { readonly [brand]: M };

/** Safe integer, in cents. Can be negative in balances. */
export type Cents = Brand<number, 'Centavos'>;
/** Monthly rate in parts per million: integer >= 0 (14.5% a.m. = 145000). */
export type Ppm = Brand<number, 'Ppm'>;
/** Valid civil date 'YYYY-MM-DD'. */
export type DateCivil = Brand<string, 'DateCivil'>;
/** Period 'YYYY-MM'. */
export type Period = Brand<string, 'Competencia'>;

export function cents(n: number): Cents {
  if (!Number.isSafeInteger(n)) throw new Error(`Invalid Cents: ${String(n)}`);
  return n as Cents;
}

export function ppm(n: number): Ppm {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`Invalid Ppm: ${String(n)}`);
  return n as Ppm;
}

const FORMAT_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const FORMAT_PERIOD = /^(\d{4})-(\d{2})$/;

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function monthDays(year: number, month: number): number {
  if (month === 2) return isLeap(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function dateCivil(s: string): DateCivil {
  const m = FORMAT_DATE.exec(s);
  if (!m) throw new Error(`Invalid DateCivil: ${s}`);
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12 || day < 1 || day > monthDays(year, month)) {
    throw new Error(`Invalid DateCivil: ${s}`);
  }
  return s as DateCivil;
}

export function period(s: string): Period {
  const m = FORMAT_PERIOD.exec(s);
  const month = Number(m?.[2]);
  if (!m || month < 1 || month > 12) throw new Error(`Invalid Period: ${s}`);
  return s as Period;
}

export const ZERO: Cents = 0 as Cents;

export function add(...values: Cents[]): Cents {
  let total = 0;
  for (const v of values) {
    total += v;
    if (!Number.isSafeInteger(total)) throw new Error('Soma fora do intervalo seguro');
  }
  return cents(total);
}

export function subtract(a: Cents, b: Cents): Cents {
  return cents(a - b);
}

export function multiply(a: Cents, factor: number): Cents {
  if (!Number.isInteger(factor)) throw new Error(`Fator deve ser inteiro: ${String(factor)}`);
  return cents(a * factor);
}
