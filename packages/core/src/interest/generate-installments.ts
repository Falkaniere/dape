import { splitInInstallments } from '../money/split-in-installments';
import { addMonths } from '../calendar/dates';
import { cents } from '../types/brands';
import type { Cents, Period, Ppm } from '../types/brands';
import { installmentPrice } from './installment-price';

export interface InstallmentGenerated {
  number: number;
  total: number;
  value: Cents;
  period: Period;
}

/**
 * Without interest (rate null or 0): splits the total, with the remainder on the 1st installment.
 * With interest: n equal installments from the Price table; `valueTotal` = installment × n.
 * Always Σ installments = valueTotal.
 */
export function generateInstallments(e: {
  total: Cents;
  n: number;
  rate: Ppm | null;
  firstPeriod: Period;
}): { valueTotal: Cents; installments: InstallmentGenerated[] } {
  const values: Cents[] =
    e.rate === null || e.rate === 0
      ? splitInInstallments(e.total, e.n)
      : Array.from({ length: e.n }, () => installmentPrice(e.total, e.rate as Ppm, e.n));
  const installments = values.map((value, i) => ({
    number: i + 1,
    total: e.n,
    value,
    period: addMonths(e.firstPeriod, i),
  }));
  return { valueTotal: cents(values.reduce((sum, v) => sum + v, 0)), installments };
}
