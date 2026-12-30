import { addDays, addMonths, referenceMonthOf, toEpochDays } from '../calendar/dates';
import { purchaseStatement, statementDates } from '../calendar/purchase-statement';
import { monthIncome } from '../occurrences/incomes';
import type { CardSnapshot, HolidaysByYear, Snapshot } from '../projection/snapshot';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';

export interface OpenStatement {
  cardId: string;
  /** Month of the due date. */
  referenceMonth: ReferenceMonth;
  closesAt: CivilDate;
  dueAt: CivilDate;
  statementId: string | null;
  /** Days that still take purchases, today included: 1 on the day before the closing. */
  daysToClose: number;
}

function daysBetween(from: CivilDate, to: CivilDate): number {
  return toEpochDays(to) - toEpochDays(from);
}

/** The statement that a purchase made today would enter. */
export function openStatement(s: Snapshot, card: CardSnapshot, today: CivilDate, holidaysByYear: HolidaysByYear): OpenStatement {
  const statement = purchaseStatement(today, card, s.statements.filter((f) => f.cardId === card.id), holidaysByYear);
  return { cardId: card.id, ...statement, daysToClose: daysBetween(today, statement.closesAt) };
}

/** The interval between two closings: from the previous closing day to the day before this one. */
export function statementCycle(
  s: Snapshot, card: CardSnapshot, month: ReferenceMonth, holidaysByYear: HolidaysByYear,
): { opensAt: CivilDate; endsAt: CivilDate; days: number } {
  const known = s.statements.filter((f) => f.cardId === card.id);
  const previous = statementDates(addMonths(month, -1), card, known, holidaysByYear).closesAt;
  const { closesAt } = statementDates(month, card, known, holidaysByYear);
  return { opensAt: previous, endsAt: addDays(closesAt, -1), days: daysBetween(previous, closesAt) };
}

export interface PayingIncome {
  incomeId: string;
  date: CivilDate;
  amount: Cents;
}

/** The income that pays a statement: the last one expected up to the due date (the largest, on the same day). */
export function payingIncome(s: Snapshot, dueAt: CivilDate): PayingIncome | null {
  const month = referenceMonthOf(dueAt);
  const expected = [month, addMonths(month, -1)].flatMap((m) =>
    s.incomes.flatMap((i): PayingIncome[] => {
      const income = monthIncome(i, m, []);
      return income === null || income.date > dueAt ? [] : [{ incomeId: i.id, date: income.date, amount: income.amount }];
    }));
  return expected.sort((a, b) => (a.date === b.date ? b.amount - a.amount : a.date < b.date ? 1 : -1))[0] ?? null;
}
