import { addMonths, daysInMonth, firstDay, lastDay, referenceMonthOf, toEpochDays } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import { medianOfRatios } from '../money/median-of-ratios';
import type { CardSnapshot, HolidaysByYear, Snapshot, TransactionSnapshot } from '../projection/snapshot';
import { cents } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';
import { openStatement, statementCycle } from './open-statement';
import { READ_FROM_DOCUMENT } from './read-from-document';
import { statementLines } from './statement-lines';
import type { StatementLine } from './statement-lines';

/**
 * CURRENT PACE (rule chosen by Jonatas on 2026-12-28): what is still to be spent until the closing is the median per day
 * of the last 3 closed cycles × the days left; a future cycle repeats the median of the whole cycles. Installments are
 * already known and other people's purchases are not a habit of the user, so neither enters.
 * A cycle only counts when it is complete: read from a document, or started after the user's first record and with
 * something recorded in it. A complete cycle in which this card was not used counts as zero, from its first use on.
 * Bills paid with the card leave as bills, so they stay out.
 */
export interface SpendingPace {
  /** How many closed cycles it is based on (1 to 3). */
  cycles: number;
  perCycle: Cents;
  /** The median of one day, which `upcoming` repeats over the days left. */
  perDay: Cents;
  /** From tomorrow until the end of the current cycle. */
  upcoming: Cents;
}

const CYCLES = 3;
/** How far back to look for complete cycles: older habits say little about today. */
const LOOKBACK = 6;

interface CycleSpending {
  amount: Cents;
  days: number;
}

function paceOf(history: readonly CycleSpending[], daysLeft: number): SpendingPace | null {
  const recent = history.slice(0, CYCLES);
  const perCycle = medianOfRatios(recent.map((c) => ({ amount: c.amount, days: 1 })), 1);
  const upcoming = medianOfRatios(recent, daysLeft);
  const perDay = medianOfRatios(recent, 1);
  return perCycle === null || perDay === null || upcoming === null ? null : { cycles: recent.length, perCycle, perDay, upcoming };
}

/** Date of the first purchase the user recorded by hand: before it, the app did not see everything. */
function firstRecord(s: Snapshot): CivilDate | null {
  const dates = s.transactions
    .filter((t) => t.type === 'expense' && t.billId === null && t.nInstallments === 1 && !READ_FROM_DOCUMENT.has(t.source))
    .map((t) => t.date);
  return dates.length === 0 ? null : dates.reduce((a, b) => (a < b ? a : b));
}

/** Whether the user recorded anything in the period: without it, "nothing spent" would be a guess. */
function inUse(s: Snapshot, from: CivilDate, until: CivilDate): boolean {
  return s.transactions.some((t) => t.date >= from && t.date <= until);
}

/** A refund larger than the spending does not turn into a negative habit. */
function total(amounts: readonly number[]): Cents {
  return cents(Math.max(0, amounts.reduce((t, a) => t + a, 0)));
}

/** A closed cycle the app saw whole, with the user's own purchases in it (installments, bills and third parties left out). */
export interface CompleteCycle extends CycleSpending {
  referenceMonth: ReferenceMonth;
  opensAt: CivilDate;
  spending: StatementLine[];
}

/** The cycles the pace of a card is based on: the last 3 complete ones, newest first. */
export function completeCycles(s: Snapshot, card: CardSnapshot, today: CivilDate, holidaysByYear: HolidaysByYear): CompleteCycle[] {
  const open = openStatement(s, card, today, holidaysByYear);
  const started = firstRecord(s);
  const transactions = new Map(s.transactions.map((t) => [t.id, t]));
  const billOf = (id: string): string | null => {
    const transaction = transactions.get(id);
    return (transaction?.type === 'reversal' ? transactions.get(transaction.reversedId ?? '') : transaction)?.billId ?? null;
  };
  const lines = statementLines(s, holidaysByYear).filter((l) => l.cardId === card.id && billOf(l.transactionId) === null);
  const [firstUse] = lines.filter((l) => l.kind === 'spending').map((l) => l.referenceMonth).sort();
  const firstMonth = new Map<string, ReferenceMonth>();
  for (const l of lines) {
    const known = firstMonth.get(l.transactionId);
    if (known === undefined || l.referenceMonth < known) firstMonth.set(l.transactionId, l.referenceMonth);
  }

  return Array.from({ length: LOOKBACK }, (_, i) => addMonths(open.referenceMonth, -1 - i)).flatMap((month): CompleteCycle[] => {
    const ofMonth = lines.filter((l) => l.referenceMonth === month);
    const spending = ofMonth.filter((l) => l.kind === 'spending');
    // The later installments of a purchase read from a document do not mean that the later statements were read too.
    const read = ofMonth.some((l) => READ_FROM_DOCUMENT.has(transactions.get(l.transactionId)?.source ?? '') && firstMonth.get(l.transactionId) === month);
    const { opensAt, endsAt, days } = statementCycle(s, card, month, holidaysByYear);
    const recordedWhole = firstUse !== undefined && month >= firstUse && started !== null && opensAt > started && inUse(s, opensAt, endsAt);
    return days > 0 && (read || recordedWhole) ? [{ referenceMonth: month, opensAt, spending, amount: total(spending.map((l) => l.amount)), days }] : [];
  }).slice(0, CYCLES);
}

/** Pace of one card, or null without a complete closed cycle. */
export function cardPace(s: Snapshot, card: CardSnapshot, today: CivilDate, holidaysByYear: HolidaysByYear): SpendingPace | null {
  // Today is one of the days to the closing and is not estimated.
  return paceOf(completeCycles(s, card, today, holidaysByYear), openStatement(s, card, today, holidaysByYear).daysToClose - 1);
}

/** Pace of what leaves the cash accounts without being a bill, an installment or someone else's (Pix, debit), by calendar month. */
export function accountPace(s: Snapshot, today: CivilDate): SpendingPace | null {
  const cash = new Set(s.accounts.filter((a) => a.inCash).map((a) => a.id));
  const isSpending = (t: TransactionSnapshot | undefined): boolean =>
    t !== undefined && t.type === 'expense' && t.accountId !== null && cash.has(t.accountId) && t.billId === null && t.counterpart === null && t.nInstallments === 1;
  const byId = new Map(s.transactions.map((t) => [t.id, t]));
  const spending = s.transactions.flatMap((t) => {
    if (isSpending(t)) return [{ month: referenceMonthOf(t.date), amount: t.totalAmount as number, source: t.source }];
    const refund = t.type === 'reversal' && t.reversedId !== null && isSpending(byId.get(t.reversedId));
    return refund ? [{ month: referenceMonthOf(t.date), amount: -t.totalAmount, source: t.source }] : [];
  });

  const started = firstRecord(s);
  const current = referenceMonthOf(today);
  const [firstUse] = spending.map((x) => x.month).sort();
  const history = Array.from({ length: LOOKBACK }, (_, i) => addMonths(current, -1 - i)).flatMap((month): CycleSpending[] => {
    const ofMonth = spending.filter((x) => x.month === month);
    const complete = ofMonth.some((x) => READ_FROM_DOCUMENT.has(x.source)) || (firstUse !== undefined && month >= firstUse && started !== null && firstDay(month) > started && inUse(s, firstDay(month), lastDay(month)));
    return complete ? [{ amount: total(ofMonth.map((x) => x.amount)), days: daysInMonth(month) }] : [];
  });
  return paceOf(history, toEpochDays(lastDay(current)) - toEpochDays(today));
}

export interface SpendingEstimates {
  /** Cycles behind the card estimate: the shortest history among the cards that have one; 0 = there is no estimate. */
  cycles: number;
  /** Active cards without a complete cycle: their future spending is not in the estimate, and the screen has to say so. */
  cardsWithoutPace: string[];
  /** By statement (month of the due date), beyond what is already on it. */
  cardSpending: { cardId: string; referenceMonth: ReferenceMonth; amount: Cents }[];
  /** By calendar month, beyond what is already recorded. */
  accountSpending: { referenceMonth: ReferenceMonth; amount: Cents }[];
}

/** Everything the projection has to estimate, for `months` statements and months ahead. Always shown as an estimate. */
export function paceEstimates(s: Snapshot, today: CivilDate, months: number, holidaysByYear: HolidaysByYear = nationalBankHolidays): SpendingEstimates {
  const ahead = (from: ReferenceMonth, pace: SpendingPace) =>
    Array.from({ length: months }, (_, i) => ({ referenceMonth: addMonths(from, i), amount: i === 0 ? pace.upcoming : pace.perCycle }));
  const cards = s.cards.filter((c) => !c.archived).flatMap((card) => {
    const pace = cardPace(s, card, today, holidaysByYear);
    return pace === null ? [] : [{ card, pace }];
  });
  const account = accountPace(s, today);
  const estimated = new Set(cards.map(({ card }) => card.id));
  return {
    cycles: cards.length === 0 ? 0 : Math.min(...cards.map((c) => c.pace.cycles)),
    cardsWithoutPace: s.cards.filter((c) => !c.archived && !estimated.has(c.id)).map((c) => c.id),
    cardSpending: cards.flatMap(({ card, pace }) =>
      ahead(openStatement(s, card, today, holidaysByYear).referenceMonth, pace).map((e) => ({ cardId: card.id, ...e }))),
    accountSpending: account === null ? [] : ahead(referenceMonthOf(today), account),
  };
}
