import { addMonths } from '../calendar/dates';
import type { Cents, ReferenceMonth } from '../types/brands';
import type { InstallmentPlan, InstallmentPlans } from './installment-plans';

export interface InstallmentRelief {
  /** First month in which less leaves. */
  referenceMonth: ReferenceMonth;
  /** How much less, per month. */
  amount: Cents;
  /** The plans whose last installment is in the month before. */
  ending: InstallmentPlan[];
}

/** The biggest drop in the installments; the first one, between equals. Rounding cents never win. */
export function installmentRelief({ drops, plans }: Pick<InstallmentPlans, 'drops' | 'plans'>): InstallmentRelief | null {
  const [first, ...others] = drops;
  if (first === undefined) return null;
  const biggest = others.reduce((a, b) => (b.amount > a.amount ? b : a), first);
  return { ...biggest, ending: plans.filter((p) => addMonths(p.endsAt, 1) === biggest.referenceMonth) };
}

export interface MonthRange {
  from: ReferenceMonth;
  to: ReferenceMonth;
  amount: Cents;
}

/** Months in a row in which the same amount leaves, joined. */
export function monthRanges({ byMonth }: Pick<InstallmentPlans, 'byMonth'>): MonthRange[] {
  const ranges: MonthRange[] = [];
  for (const { referenceMonth, amount } of byMonth) {
    const last = ranges.at(-1);
    if (last?.amount === amount) last.to = referenceMonth;
    else ranges.push({ from: referenceMonth, to: referenceMonth, amount });
  }
  return ranges;
}
