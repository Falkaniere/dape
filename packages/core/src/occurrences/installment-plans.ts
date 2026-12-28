import { addMonths, referenceMonthOf } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import type { HolidaysByYear, InstallmentSnapshot, Snapshot, TransactionSnapshot } from '../projection/snapshot';
import { statementDepartures } from '../statement/statement-departures';
import { ZERO, add, cents } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';

export interface InstallmentPlan {
  transactionId: string;
  description: string;
  /** null: a booklet paid from the account. */
  cardId: string | null;
  nextNumber: number;
  count: number;
  /** Amount of the next installment. */
  amount: Cents;
  remaining: number;
  remainingAmount: Cents;
  endsAt: ReferenceMonth;
}

export interface InstallmentPlans {
  plans: InstallmentPlan[];
  /** What leaves in installments in each month, from the next one to the last one. */
  byMonth: { referenceMonth: ReferenceMonth; amount: Cents }[];
  /** Months in which less leaves than in the month before, and how much less. */
  drops: { referenceMonth: ReferenceMonth; amount: Cents }[];
  remainingAmount: Cents;
}

interface Upcoming {
  transaction: TransactionSnapshot;
  month: ReferenceMonth;
  installment: InstallmentSnapshot;
}

function planOf(upcoming: readonly Upcoming[]): InstallmentPlan[] {
  const sorted = [...upcoming].sort((a, b) => a.installment.number - b.installment.number);
  const [next, last] = [sorted[0], sorted[sorted.length - 1]];
  if (!next || !last) return [];
  return [{
    transactionId: next.transaction.id, description: next.transaction.description, cardId: next.transaction.cardId,
    nextNumber: next.installment.number, count: next.installment.total, amount: next.installment.amount,
    remaining: sorted.length, remainingAmount: add(...sorted.map((u) => u.installment.amount)), endsAt: last.month,
  }];
}

function monthly(upcoming: readonly Upcoming[]): InstallmentPlans['byMonth'] {
  const months = upcoming.map((u) => u.month).sort();
  const [first, last] = [months[0], months[months.length - 1]];
  const result: InstallmentPlans['byMonth'] = [];
  if (first === undefined || last === undefined) return result;
  for (let month = first; month <= last; month = addMonths(month, 1)) {
    result.push({ referenceMonth: month, amount: add(...upcoming.filter((u) => u.month === month).map((u) => u.installment.amount)) });
  }
  return result;
}

/** The user's installment purchases that still have something to leave. Other people's and fully reversed ones stay out. */
export function installmentPlans(s: Snapshot, today: CivilDate, holidaysByYear: HolidaysByYear = nationalBankHolidays): InstallmentPlans {
  const departure = statementDepartures(s, holidaysByYear);
  const reversed = (t: TransactionSnapshot): boolean =>
    s.transactions.filter((r) => r.type === 'reversal' && r.reversedId === t.id).reduce((total, r) => total + r.totalAmount, 0) >= t.totalAmount;
  const purchases = s.transactions.filter((t) => t.type === 'expense' && t.nInstallments > 1 && t.counterpart === null && !reversed(t));

  const upcomingOf = (transaction: TransactionSnapshot): Upcoming[] =>
    s.installments.filter((i) => i.transactionId === transaction.id).flatMap((installment) => {
      if (transaction.cardId === null) {
        const dueAt = installment.dueAt ?? transaction.date;
        return dueAt <= today ? [] : [{ transaction, installment, month: referenceMonthOf(dueAt) }];
      }
      const leaves = departure(transaction.cardId, installment.referenceMonth);
      return leaves === null || leaves.paid !== null || leaves.date <= today ? [] : [{ transaction, installment, month: installment.referenceMonth }];
    });

  const upcoming = purchases.map(upcomingOf);
  const byMonth = monthly(upcoming.flat());
  const drops = byMonth.flatMap(({ referenceMonth, amount }, i) => {
    const relief = amount - (byMonth[i + 1]?.amount ?? 0);
    return relief > 0 ? [{ referenceMonth: addMonths(referenceMonth, 1), amount: cents(relief) }] : [];
  });
  return { plans: upcoming.flatMap(planOf), byMonth, drops, remainingAmount: byMonth.reduce((t, m) => add(t, m.amount), ZERO) };
}
