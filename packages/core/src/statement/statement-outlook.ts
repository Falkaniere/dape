import { referenceMonthOf } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import { accountBalance } from '../projection/balances';
import { OUTLOOK_MONTHS, balanceOutlook } from '../projection/balance-outlook';
import type { OutlookStep } from '../projection/balance-outlook';
import { calculatedStatements, cashMovements } from '../projection/effects';
import type { PendingItem } from '../projection/project';
import type { CardSnapshot, HolidaysByYear, Snapshot } from '../projection/snapshot';
import { ZERO, add, cents, civilDate } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';
import { dueDateBalance } from './due-date-balance';
import { openStatement, payingIncome } from './open-statement';
import type { OpenStatement } from './open-statement';
import type { SpendingEstimates } from './spending-pace';
import { statementBreakdown, takeFrom } from './statement-breakdown';
import { statementDepartures } from './statement-departures';
import { leavingStatements } from './unpaid-statements';

export type MissingData = 'card' | 'card_account' | 'income' | 'balance';

export interface StatementOutlook {
  type: 'complete';
  /** Month in which the open statements are due: the ceiling is of that month. */
  referenceMonth: ReferenceMonth;
  /** Open statements due in that month, each with its own dates. */
  statements: (OpenStatement & { current: Cents })[];
  /** How large the statements of the month can be without the balance ending below zero: ceiling = income + previous balance − other outflows. */
  ceiling: Cents;
  ceilingParts: { income: Cents; previousBalance: Cents; otherOutflows: Cents };
  /** How much of `previousBalance` and `otherOutflows` is estimated spending outside the card. The screen has to say so. */
  estimatedInCeiling: { previousBalance: Cents; otherOutflows: Cents };
  /** What is still owed in the statements due in the month, third parties included: the bank charges everything. */
  current: Cents;
  /** They add up to `current`. `people` are the third parties, largest first. */
  currentParts: { spending: Cents; installments: Cents; thirdParties: Cents; people: string[] };
  /** Ceiling minus current; negative when it is above the ceiling. */
  left: Cents;
  /** Days until the last of the open statements closes. */
  daysToClose: number;
  /** `left` split by the days until the closing, rounded DOWN; 0 above the ceiling. */
  perDay: Cents;
  /** Estimate of how the open statements close (cards without a pace are in `cardsWithoutPace`); null without history to estimate from. */
  projected: Cents | null;
  /**
   * What is missing on the due date because part of the month's money only arrives later, with what is already on the
   * statements; 0 if nothing is, or if the month is short anyway (that is what `left` says).
   */
  dueDateShortfall: Cents;
  steps: OutlookStep[];
  /** The same months if the statements stop at the ceiling (or at what was already spent, when above it). */
  atCeiling: OutlookStep[];
}

export type StatementOutlookResult =
  | StatementOutlook
  | { type: 'missing'; missing: MissingData[] }
  | { type: 'incomplete'; pendingItems: PendingItem[] };

/** Active cards whose statement leaves the cash. A card paid from money outside it (a reserve) does not weigh on the balance. */
function cashCards(s: Snapshot): CardSnapshot[] {
  const cash = new Set(s.accounts.filter((a) => a.inCash).map((a) => a.id));
  return s.cards.filter((c) => !c.archived && cash.has(c.paymentAccountId));
}

/** First month in which an open statement is due, with every open statement due in it. Null without such a card. */
function dueNext(s: Snapshot, today: CivilDate, holidaysByYear: HolidaysByYear): { month: ReferenceMonth; statements: OpenStatement[] } | null {
  const departure = statementDepartures(s, holidaysByYear);
  const open = cashCards(s).map((card) => {
    const statement = openStatement(s, card, today, holidaysByYear);
    return { statement, month: referenceMonthOf(departure(card.id, statement.referenceMonth)?.dueAt ?? statement.dueAt) };
  });
  const [month] = open.map((o) => o.month).sort();
  return month === undefined ? null : { month, statements: open.filter((o) => o.month === month).map((o) => o.statement) };
}

function missingData(s: Snapshot, today: CivilDate, statements: readonly OpenStatement[] | undefined): MissingData[] {
  const lastDue = statements?.map((o) => o.dueAt).sort().at(-1) ?? today;
  const cash = s.accounts.filter((a) => a.inCash);
  const missing: MissingData[] = [];
  const active = s.cards.filter((c) => !c.archived);
  const orphan = active.some((c) => !s.accounts.some((a) => a.id === c.paymentAccountId));
  if (active.length === 0) missing.push('card');
  else if (orphan || statements === undefined) missing.push('card_account');
  if (payingIncome(s, lastDue) === null) missing.push('income');
  if (cash.length === 0 || cash.some((a) => !accountBalance(s, a.id, today, []).ok)) missing.push('balance');
  return missing;
}

/** Lowers the outflows of one month by `amount`: that month's balance and every later one go up by it. */
function withLessOutflow(steps: readonly OutlookStep[], month: ReferenceMonth, amount: number): OutlookStep[] {
  return steps.map((step) => {
    if (step.referenceMonth < month) return step;
    const later = { ...step, endBalance: cents(step.endBalance + amount) };
    if (step.referenceMonth > month) return later;
    return { ...later, outflows: cents(step.outflows - amount), parts: { ...step.parts, cardEstimate: cents(step.parts.cardEstimate - amount) } };
  });
}

/** The open statement against its ceiling: how much still fits, how much per day and what happens to the balance. */
export function statementOutlook(
  s: Snapshot, today: CivilDate, estimates: SpendingEstimates, holidaysByYear: HolidaysByYear = nationalBankHolidays,
): StatementOutlookResult {
  const next = dueNext(s, today, holidaysByYear);
  const missing = missingData(s, today, next?.statements);
  if (next === null || missing.length > 0) return { type: 'missing', missing };
  const outlook = balanceOutlook(s, today, estimates, OUTLOOK_MONTHS, holidaysByYear);
  if (outlook.type === 'incomplete') return outlook;

  const { steps } = outlook;
  const index = steps.findIndex((x) => x.referenceMonth === next.month);
  const step = steps[index];
  if (!step) throw new Error('The open statement is due outside the outlook');
  const { parts } = step;

  const { current, currentParts } = owedInMonth(s, today, next, holidaysByYear);
  const closing = add(current, parts.cardEstimate);
  const ceiling = add(step.endBalance, closing);
  const income = cents(step.inflows - step.settledInflows);
  const otherOutflows = cents(step.outflows - parts.settled - closing);
  const left = cents(ceiling - current);
  const daysToClose = Math.max(...next.statements.map((o) => o.daysToClose));
  const stopped = Math.max(current, Math.min(closing, ceiling));

  const isOpen = (cardId: string, month: ReferenceMonth): boolean => next.statements.some((o) => o.cardId === cardId && o.referenceMonth === month);
  const openEstimate = add(...estimates.cardSpending.filter((e) => isOpen(e.cardId, e.referenceMonth)).map((e) => e.amount));
  const previousBalance = cents(ceiling - income + otherOutflows);
  const monthStart = steps[index - 1]?.endBalance ?? balanceToday(s, today, holidaysByYear);
  const shortfall = dueDateShortfall(s, today, next.month, { monthStart, debtPayments: parts.debtPayments }, holidaysByYear);
  return {
    type: 'complete',
    referenceMonth: next.month,
    statements: next.statements.map((o) => ({ ...o, current: owedNow(s, o, holidaysByYear) })),
    ceiling,
    ceilingParts: { income, previousBalance, otherOutflows },
    estimatedInCeiling: { previousBalance: add(...steps.slice(0, index).map((x) => x.parts.accountEstimate)), otherOutflows: parts.accountEstimate },
    current,
    currentParts,
    left,
    daysToClose,
    perDay: left > 0 ? cents(Math.floor(left / Math.max(1, daysToClose))) : ZERO,
    projected: estimates.cycles === 0 ? null : add(current, openEstimate),
    dueDateShortfall: shortfall > Math.max(0, -left) ? shortfall : ZERO,
    steps,
    atCeiling: stopped === closing ? steps : withLessOutflow(steps, next.month, closing - stopped),
  };
}

/** What the statement has so far, without what was paid in advance. */
function owedNow(s: Snapshot, open: OpenStatement, holidaysByYear: HolidaysByYear): Cents {
  const total = calculatedStatements(s, holidaysByYear).find((f) => f.cardId === open.cardId && f.referenceMonth === open.referenceMonth)?.total ?? ZERO;
  const advance = statementDepartures(s, holidaysByYear)(open.cardId, open.referenceMonth)?.advance ?? ZERO;
  return advance > 0 ? cents(Math.max(0, total - advance)) : total;
}

/** What is owed in every statement due in the month: the open ones and any other not yet paid. Recorded payments stay out. */
function owedInMonth(
  s: Snapshot, today: CivilDate, next: { month: ReferenceMonth; statements: OpenStatement[] }, holidaysByYear: HolidaysByYear,
): Pick<StatementOutlook, 'current' | 'currentParts'> {
  const keyOf = (f: { cardId: string; referenceMonth: ReferenceMonth }): string => `${f.cardId}|${f.referenceMonth}`;
  const others = leavingStatements(s, today, holidaysByYear).filter((f) => referenceMonthOf(f.dueAt) === next.month);
  const owed = new Map([
    ...others.map((f): [string, Cents] => [keyOf(f), f.owed]),
    ...next.statements.map((o): [string, Cents] => [keyOf(o), owedNow(s, o, holidaysByYear)]),
  ]);
  const statements = calculatedStatements(s, holidaysByYear).filter((f) => owed.has(keyOf(f)));
  const parts = statements.map((f) => {
    const { spending, installments, thirdPartyTotal: thirdParties } = statementBreakdown(f.lines);
    const paid = takeFrom({ spending, installments, thirdParties }, f.total - (owed.get(keyOf(f)) ?? 0));
    return { spending: cents(spending - paid.spending), installments: cents(installments - paid.installments), thirdParties: cents(thirdParties - paid.thirdParties) };
  });
  const sum = (part: 'spending' | 'installments' | 'thirdParties'): Cents => add(...parts.map((p) => p[part]));
  return {
    current: add(...owed.values()),
    currentParts: {
      spending: sum('spending'), installments: sum('installments'), thirdParties: sum('thirdParties'),
      people: statementBreakdown(statements.flatMap((f) => f.lines)).thirdParties.map((p) => p.counterpart),
    },
  };
}

function balanceToday(s: Snapshot, today: CivilDate, holidaysByYear: HolidaysByYear): Cents {
  const movements = cashMovements(s, civilDate('0001-01-01'), today, holidaysByYear);
  return add(...s.accounts.filter((a) => a.inCash).map((a) => {
    const balance = accountBalance(s, a.id, today, movements);
    return balance.ok ? balance.value : ZERO;
  }));
}

/** The worst of the due dates of the month, when it is below zero, with what is already on the statements. */
function dueDateShortfall(
  s: Snapshot, today: CivilDate, month: ReferenceMonth, known: { monthStart: Cents; debtPayments: Cents }, holidaysByYear: HolidaysByYear,
): Cents {
  const dueDates = leavingStatements(s, today, holidaysByYear).map((f) => f.dueAt).filter((date) => date > today && referenceMonthOf(date) === month);
  const balances = [...new Set(dueDates)].map((dueAt) => dueDateBalance(s, today, { ...known, dueAt }, holidaysByYear));
  return cents(Math.max(0, ...balances.map((b) => -b)));
}
