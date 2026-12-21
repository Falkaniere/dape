/**
 * Branded types of the domain. The only file allowed to do `as Cents` etc.:
 * all the rest of the code goes through the constructors below.
 */
declare const marca: unique symbol;
type Marca<T, M extends string> = T & { readonly [marca]: M };

/** Safe integer, in cents. May be negative in balances. */
export type Cents = Marca<number, 'Centavos'>;
/** Monthly rate in parts per million: integer >= 0 (14.5% a.m. = 145000). */
export type Ppm = Marca<number, 'Ppm'>;
/** Valid civil date 'YYYY-MM-DD'. */
export type CivilDate = Marca<string, 'DataCivil'>;
/** Reference month 'YYYY-MM'. */
export type ReferenceMonth = Marca<string, 'Competencia'>;

export function cents(n: number): Cents {
  if (!Number.isSafeInteger(n)) throw new Error(`Invalid Cents: ${String(n)}`);
  return n as Cents;
}

export function ppm(n: number): Ppm {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`Invalid Ppm: ${String(n)}`);
  return n as Ppm;
}

const DATE_FORMAT = /^(\d{4})-(\d{2})-(\d{2})$/;
const REFERENCE_MONTH_FORMAT = /^(\d{4})-(\d{2})$/;

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function monthDays(year: number, month: number): number {
  if (month === 2) return isLeap(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function civilDate(s: string): CivilDate {
  const m = DATE_FORMAT.exec(s);
  if (!m) throw new Error(`Invalid CivilDate: ${s}`);
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12 || day < 1 || day > monthDays(year, month)) {
    throw new Error(`Invalid CivilDate: ${s}`);
  }
  return s as CivilDate;
}

export function referenceMonth(s: string): ReferenceMonth {
  const m = REFERENCE_MONTH_FORMAT.exec(s);
  const month = Number(m?.[2]);
  if (!m || month < 1 || month > 12) throw new Error(`Invalid ReferenceMonth: ${s}`);
  return s as ReferenceMonth;
}

export const ZERO: Cents = 0 as Cents;

export function add(...amounts: Cents[]): Cents {
  let total = 0;
  for (const v of amounts) {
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
