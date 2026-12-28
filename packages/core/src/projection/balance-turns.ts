import type { ReferenceMonth } from '../types/brands';
import type { OutlookStep } from './balance-outlook';

export interface BalanceTurns {
  /** It is below zero before the first month ends: there is no month in which it runs out. */
  alreadyNegative: boolean;
  /** First month that ends below zero; null when it is already there, or never gets there. */
  runsOut: ReferenceMonth | null;
  /** First month after that which ends at zero or more. */
  recovers: ReferenceMonth | null;
  /** First month after recovering which ends below zero again. */
  runsOutAgain: ReferenceMonth | null;
}

/** The balance crossing zero, in the order it happens. `outlookMarks` names the lowest point; this tells the story. */
export function balanceTurns(steps: readonly Pick<OutlookStep, 'referenceMonth' | 'endBalance'>[], alreadyNegative: boolean): BalanceTurns {
  const after = (from: number, negative: boolean): number => steps.findIndex((s, i) => i >= from && s.endBalance < 0 === negative);
  const month = (index: number): ReferenceMonth | null => steps[index]?.referenceMonth ?? null;
  const out = alreadyNegative ? 0 : after(0, true);
  const back = out < 0 ? -1 : after(out, false);
  const again = back < 0 ? -1 : after(back, true);
  return { alreadyNegative, runsOut: alreadyNegative ? null : month(out), recovers: month(back), runsOutAgain: month(again) };
}
