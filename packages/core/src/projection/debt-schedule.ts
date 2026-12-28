import { addMonths, referenceMonthOf } from '../calendar/dates';
import { applyMonthInterest } from '../interest/apply-month-interest';
import { cents } from '../types/brands';
import type { Cents, CivilDate, Ppm, ReferenceMonth } from '../types/brands';
import { debtBalance } from './balances';
import type { DebtSnapshot, Snapshot } from './snapshot';

/** Maximum balance the core accepts to simulate: above it the debt is absurd and stops accruing interest. */
const SIMULATED_MAX_BALANCE = 1_000_000_000_000_000;

/** What was really paid of a debt in a month: the month total and the part dated after today. */
export interface DebtPayments {
  month: number;
  future: number;
}

const NOTHING_PAID: DebtPayments = { month: 0, future: 0 };

export const debtMonthKey = (debtId: string, month: ReferenceMonth): string => `${debtId}|${month}`;

/** Real debt payments, by `debtMonthKey`. */
export function realDebtPayments(s: Snapshot, today: CivilDate): Map<string, DebtPayments> {
  const map = new Map<string, DebtPayments>();
  for (const l of s.transactions) {
    if (l.type !== 'debt_payment' || l.debtId === null) continue;
    const key = debtMonthKey(l.debtId, referenceMonthOf(l.date));
    const current = map.get(key) ?? NOTHING_PAID;
    map.set(key, { month: current.month + l.totalAmount, future: current.future + (l.date > today ? l.totalAmount : 0) });
  }
  return map;
}

/** One month of a debt: interest → real future payment → what is left of the planned payment. */
export function advanceDebtMonth(
  { balance, rate, planned }: { balance: number; rate: Ppm; planned: number }, real: DebtPayments = NOTHING_PAID,
): { interest: number; plannedDue: number; balance: number } {
  const yields = balance > SIMULATED_MAX_BALANCE ? { balance, interest: 0 } : applyMonthInterest(cents(balance), rate);
  const afterReal = yields.balance - Math.min(real.future, yields.balance);
  const plannedDue = Math.min(Math.max(0, planned - real.month), afterReal);
  return { interest: yields.interest, plannedDue, balance: afterReal - plannedDue };
}

export interface DebtScheduleMonth {
  referenceMonth: ReferenceMonth;
  /** Planned payment still to be made in the month. */
  planned: Cents;
  /** Balance after it. */
  balance: Cents;
}

/**
 * The debt month by month from the current one, exactly as the projection sees it, up to the month it ends or `months`.
 * Null when the balance or the planned payment is unknown. Without a rate, no interest is invented.
 */
export function debtSchedule(s: Snapshot, debt: DebtSnapshot, today: CivilDate, months: number): DebtScheduleMonth[] | null {
  const read = debtBalance(s, debt.id, today);
  if (!read.ok || debt.plannedPayment === null) return null;
  const payments = realDebtPayments(s, today);
  const schedule: DebtScheduleMonth[] = [];
  let balance = Math.max(0, read.value);
  for (let k = 0; k < months && balance > 0; k++) {
    const referenceMonth = addMonths(referenceMonthOf(today), k);
    const step = advanceDebtMonth({ balance, rate: debt.rate ?? (0 as Ppm), planned: debt.plannedPayment }, payments.get(debtMonthKey(debt.id, referenceMonth)));
    balance = step.balance;
    schedule.push({ referenceMonth, planned: cents(step.plannedDue), balance: cents(balance) });
  }
  return schedule;
}
