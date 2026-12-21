import type { ReferenceMonth, CivilDate } from '../types/brands';
import { adjustForBusinessDay } from './business-day';
import { referenceMonthOf, addMonths, lastValidDay } from './dates';

export interface KnownStatement {
  id: string;
  referenceMonth: ReferenceMonth;
  closesAt: CivilDate;
  dueAt: CivilDate;
}

export interface CardDays {
  closingDay: number;
  dueDay: number;
}

type HolidaysByYear = (year: number) => ReadonlySet<CivilDate>;

const SEARCH_LIMIT = 24;

/**
 * Default dates of a statement. The reference month is the month of the DUE DATE.
 * Due date: last valid day of the month, adjusted to a business day.
 * Closing: in the same month if closingDay < dueDay; otherwise in the previous month. Not adjusted.
 */
export function statementDefaultDates(
  c: ReferenceMonth,
  card: CardDays,
  holidays: ReadonlySet<CivilDate>,
): { closesAt: CivilDate; dueAt: CivilDate } {
  const dueAt = adjustForBusinessDay(lastValidDay(c, card.dueDay), holidays);
  const closingMonth = card.closingDay < card.dueDay ? c : addMonths(c, -1);
  return { closesAt: lastValidDay(closingMonth, card.closingDay), dueAt };
}

/**
 * A purchase falls on the first statement with `purchaseDate < closesAt`: a purchase ON the closing day goes to the
 * next one (🔶 to be confirmed on the real golden). Uses the dates in `known` when the reference month exists there.
 */
export function purchaseStatement(
  purchaseDate: CivilDate,
  card: CardDays,
  known: readonly KnownStatement[],
  holidaysByYear: HolidaysByYear,
): { referenceMonth: ReferenceMonth; closesAt: CivilDate; dueAt: CivilDate; statementId: string | null } {
  let referenceMonth = referenceMonthOf(purchaseDate);
  for (let i = 0; i < SEARCH_LIMIT; i++, referenceMonth = addMonths(referenceMonth, 1)) {
    const knownItem = known.find((f) => f.referenceMonth === referenceMonth);
    const { closesAt, dueAt } =
      knownItem ?? statementDefaultDates(referenceMonth, card, holidaysByYear(Number(referenceMonth.slice(0, 4))));
    if (purchaseDate < closesAt) return { referenceMonth, closesAt, dueAt, statementId: knownItem?.id ?? null };
  }
  throw new Error('No statement found for the purchase (inconsistent statement dates)');
}
