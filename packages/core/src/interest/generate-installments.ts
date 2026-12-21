import { splitInInstallments } from '../money/split-in-installments';
import { addMonths } from '../calendar/dates';
import { cents } from '../types/brands';
import type { Cents, ReferenceMonth, Ppm } from '../types/brands';
import { installmentPrice } from './installment-price';

export interface GeneratedInstallment {
  number: number;
  total: number;
  amount: Cents;
  referenceMonth: ReferenceMonth;
}

/**
 * Without interest (rate null or 0): splits the total, with the remainder on the 1st installment.
 * With interest: n equal installments from the Price table; `totalAmount` = installment × n.
 * Always Σ installments = totalAmount.
 */
export function generateInstallments(e: {
  total: Cents;
  n: number;
  rate: Ppm | null;
  firstReferenceMonth: ReferenceMonth;
}): { totalAmount: Cents; installments: GeneratedInstallment[] } {
  const amounts: Cents[] =
    e.rate === null || e.rate === 0
      ? splitInInstallments(e.total, e.n)
      : Array.from({ length: e.n }, () => installmentPrice(e.total, e.rate as Ppm, e.n));
  const installments = amounts.map((amount, i) => ({
    number: i + 1,
    total: e.n,
    amount,
    referenceMonth: addMonths(e.firstReferenceMonth, i),
  }));
  return { totalAmount: cents(amounts.reduce((sum, v) => sum + v, 0)), installments };
}
