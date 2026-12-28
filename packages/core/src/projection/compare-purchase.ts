import { addDays, addMonths, firstDay, referenceMonthOf } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import type { SpendingEstimates } from '../statement/spending-pace';
import { cents } from '../types/brands';
import type { Cents, CivilDate, Ppm, ReferenceMonth } from '../types/brands';
import { ID_SIMULATED_PURCHASE, applySimulatedPurchase } from './apply-simulated-purchase';
import type { SimulatedPurchase } from './apply-simulated-purchase';
import { OUTLOOK_MONTHS, balanceOutlook } from './balance-outlook';
import type { OutlookStep } from './balance-outlook';
import { balanceTurns } from './balance-turns';
import type { BalanceTurns } from './balance-turns';
import { anchorDate } from './balances';
import { cashToday } from './cash-today';
import type { PendingItem } from './project';
import type { HolidaysByYear, Snapshot } from './snapshot';

export interface PurchaseIdea {
  amount: Cents;
  /** For the option in installments; 1 leaves that option out. */
  nInstallments: number;
  /** Interest of the installments; null: none. */
  rate: Ppm | null;
  paymentMethod: SimulatedPurchase['paymentMethod'];
  /** When the user would rather buy; null: the first month in which it fits is searched. */
  laterDate: CivilDate | null;
}

export interface BalanceImpact {
  /** The lowest balance at the end of a month, with every month tied on it. */
  lowest: { months: ReferenceMonth[]; endBalance: Cents };
  turns: BalanceTurns;
}

export interface PurchaseOption extends BalanceImpact {
  kind: 'installments' | 'now' | 'later';
  date: CivilDate;
  nInstallments: number;
  /** The first one, interest included; the whole amount when paid at once. */
  installment: Cents;
  /** The purchase takes the balance below zero, at once or at the end of a month, or lower than it already would be. */
  worsens: boolean;
  /** First month the purchase weighs on, and how it ends; null when it only does so after the period. */
  firstMonth: { referenceMonth: ReferenceMonth; endBalance: Cents } | null;
}

export interface PurchaseComparison {
  type: 'complete';
  without: BalanceImpact;
  options: PurchaseOption[];
  /** `chosen` by the user, `found`, `none` fits in the period, or `not_needed`: buying now already makes no month worse. */
  later: 'chosen' | 'found' | 'none' | 'not_needed';
  /** The first and the last month the comparison sees. */
  from: ReferenceMonth;
  until: ReferenceMonth;
}

/** A movement on the day of the reported balance is taken as already inside it. A purchase that was not made yet never is. */
function dateOfNow(s: Snapshot, today: CivilDate, method: PurchaseIdea['paymentMethod']): CivilDate {
  return 'accountId' in method && anchorDate(s, method.accountId, today) === today ? addDays(today, 1) : today;
}

/** Ways of making the same purchase, against not making it, over the same months of the Projeção screen. Ties stay ties: nothing is ranked. */
export function comparePurchase(
  s: Snapshot, today: CivilDate, estimates: SpendingEstimates, idea: PurchaseIdea, holidaysByYear: HolidaysByYear = nationalBankHolidays,
): PurchaseComparison | { type: 'incomplete'; pendingItems: PendingItem[] } {
  const base = balanceOutlook(s, today, estimates, OUTLOOK_MONTHS, holidaysByYear);
  if (base.type === 'incomplete') return base;
  const cash = cashToday(s, today) ?? cents(0);
  const impactOf = (steps: readonly OutlookStep[], alreadyNegative: boolean): BalanceImpact => {
    const endBalance = cents(Math.min(...steps.map((x) => x.endBalance)));
    return { lowest: { months: steps.filter((x) => x.endBalance === endBalance).map((x) => x.referenceMonth), endBalance }, turns: balanceTurns(steps, alreadyNegative) };
  };

  const optionOf = (kind: PurchaseOption['kind'], nInstallments: number, date: CivilDate): PurchaseOption => {
    const purchase = { amount: idea.amount, nInstallments, rate: nInstallments === 1 ? null : idea.rate, paymentMethod: idea.paymentMethod, date };
    const applied = applySimulatedPurchase(s, purchase);
    // The estimates are the ones without the purchase: buying a TV is not a new habit.
    const outlook = balanceOutlook(applied, today, estimates, OUTLOOK_MONTHS, holidaysByYear);
    if (outlook.type === 'incomplete') throw new Error('The purchase made the outlook incomplete');
    const changed = outlook.steps.filter((x, i) => x.endBalance !== base.steps[i]?.endBalance);
    const [first] = changed;
    const installment = applied.installments.find((i) => i.transactionId === ID_SIMULATED_PURCHASE)?.amount ?? idea.amount;
    // From an account the money leaves at once: the balance can go below zero days before a salary that hides it at the end of the month.
    const cashAfter = 'accountId' in idea.paymentMethod && kind !== 'later' ? cash - installment : cash;
    return {
      kind, date, nInstallments, ...impactOf(outlook.steps, cashAfter < 0), installment,
      worsens: changed.some((x) => x.endBalance < 0) || (cashAfter < cash && cashAfter < 0),
      firstMonth: first ? { referenceMonth: first.referenceMonth, endBalance: first.endBalance } : null,
    };
  };

  const month = referenceMonthOf(today);
  const payingNow = dateOfNow(s, today, idea.paymentMethod);
  const now = optionOf('now', 1, payingNow);
  const search = (): PurchaseOption | undefined => {
    for (let k = 1; k < OUTLOOK_MONTHS; k++) {
      const option = optionOf('later', 1, firstDay(addMonths(month, k)));
      if (option.firstMonth !== null && !option.worsens) return option;
    }
    return undefined;
  };
  const chosen = idea.laterDate !== null && idea.laterDate > today ? optionOf('later', 1, idea.laterDate) : undefined;
  const found = chosen === undefined && now.worsens ? search() : undefined;
  return {
    type: 'complete',
    without: impactOf(base.steps, cash < 0),
    options: [...(idea.nInstallments > 1 ? [optionOf('installments', idea.nInstallments, payingNow)] : []), now, ...[chosen ?? found].filter((o) => o !== undefined)],
    later: chosen ? 'chosen' : found ? 'found' : now.worsens ? 'none' : 'not_needed',
    from: month,
    until: addMonths(month, OUTLOOK_MONTHS - 1),
  };
}
