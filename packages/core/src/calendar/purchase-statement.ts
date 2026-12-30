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

/** Dates of a statement: the ones the bank reported (it may close early), or the default ones of the card. */
export function statementDates(
  referenceMonth: ReferenceMonth,
  card: CardDays,
  known: readonly KnownStatement[],
  holidaysByYear: HolidaysByYear,
): { closesAt: CivilDate; dueAt: CivilDate; statementId: string | null } {
  const knownItem = known.find((f) => f.referenceMonth === referenceMonth);
  const { closesAt, dueAt } = knownItem ?? statementDefaultDates(referenceMonth, card, holidaysByYear(Number(referenceMonth.slice(0, 4))));
  return { closesAt, dueAt, statementId: knownItem?.id ?? null };
}

/** A statement takes no more purchases from its closing day on, that day included. */
export function hasClosed(closesAt: CivilDate, day: CivilDate): boolean {
  return day >= closesAt;
}

/**
 * A purchase falls on the first statement not yet closed on its date: a purchase ON the closing day goes to the next one
 * (decided by Jonatas on 2026-12-30). Uses the dates in `known` when the reference month exists there.
 */
export function purchaseStatement(
  purchaseDate: CivilDate,
  card: CardDays,
  known: readonly KnownStatement[],
  holidaysByYear: HolidaysByYear,
): { referenceMonth: ReferenceMonth; closesAt: CivilDate; dueAt: CivilDate; statementId: string | null } {
  let referenceMonth = referenceMonthOf(purchaseDate);
  for (let i = 0; i < SEARCH_LIMIT; i++, referenceMonth = addMonths(referenceMonth, 1)) {
    const dates = statementDates(referenceMonth, card, known, holidaysByYear);
    if (!hasClosed(dates.closesAt, purchaseDate)) return { referenceMonth, ...dates };
  }
  throw new Error('No statement found for the purchase (inconsistent statement dates)');
}
