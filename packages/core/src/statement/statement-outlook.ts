import { referenceMonthOf } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import { accountBalance } from '../projection/balances';
import { OUTLOOK_MONTHS, balanceOutlook } from '../projection/balance-outlook';
import type { OutlookStep } from '../projection/balance-outlook';
import { cashMovements } from '../projection/effects';
import type { PendingItem } from '../projection/project';
import type { HolidaysByYear, Snapshot } from '../projection/snapshot';
import { ZERO, add, cents, civilDate } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';
import { dueDateBalance } from './due-date-balance';
import { openStatement, payingIncome } from './open-statement';
import type { OpenStatement } from './open-statement';
import type { SpendingEstimates } from './spending-pace';
import { statementDepartures } from './statement-departures';
import { statementLines } from './statement-lines';

export type MissingData = 'card' | 'income' | 'balance';

export interface StatementOutlook {
  type: 'complete';
  /** Month in which the open statements are due: the ceiling is of that month. */
  referenceMonth: ReferenceMonth;
  /** Open statements due in that month, each with its own dates. */
  statements: (OpenStatement & { current: Cents })[];
  /** How large the statements of the month can be without the balance ending below zero: ceiling = income + previous balance − other outflows. */
  ceiling: Cents;
  ceilingParts: { income: Cents; previousBalance: Cents; otherOutflows: Cents };
  /** What the statements due in the month already have, third parties included: the bank charges everything. */
  current: Cents;
  /** Ceiling minus current; negative when it is above the ceiling. */
  left: Cents;
  /** Days until the last of the open statements closes. */
  daysToClose: number;
  /** `left` split by the days until the closing, rounded DOWN; 0 above the ceiling. */
  perDay: Cents;
  /** Estimate of how the statements close; null without history to estimate from. */
  projected: Cents | null;
  /** What is missing on the due date even when the month ends well (income after the due date); 0 if nothing is. */
  dueDateShortfall: Cents;
  steps: OutlookStep[];
  /** The same months if the statements stop at the ceiling (or at what was already spent, when above it). */
  atCeiling: OutlookStep[];
}

export type StatementOutlookResult =
  | StatementOutlook
  | { type: 'missing'; missing: MissingData[] }
  | { type: 'incomplete'; pendingItems: PendingItem[] };

/** First month in which an open statement is due, with every open statement due in it. Null without an active card. */
function dueNext(s: Snapshot, today: CivilDate, holidaysByYear: HolidaysByYear): { month: ReferenceMonth; statements: OpenStatement[] } | null {
  const departure = statementDepartures(s, holidaysByYear);
  const open = s.cards.filter((c) => !c.archived).map((card) => {
    const statement = openStatement(s, card, today, holidaysByYear);
    return { statement, month: referenceMonthOf(departure(card.id, statement.referenceMonth)?.date ?? statement.dueAt) };
  });
  const [month] = open.map((o) => o.month).sort();
  return month === undefined ? null : { month, statements: open.filter((o) => o.month === month).map((o) => o.statement) };
}

function missingData(s: Snapshot, today: CivilDate, statements: readonly OpenStatement[] | undefined): MissingData[] {
  const lastDue = statements?.map((o) => o.dueAt).sort().at(-1) ?? today;
  const cash = s.accounts.filter((a) => a.inCash);
  const missing: MissingData[] = [];
  if (statements === undefined) missing.push('card');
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

  const current = add(parts.cardSpending, parts.installments, parts.thirdParties);
  const closing = add(current, parts.cardEstimate);
  const ceiling = add(step.endBalance, closing);
  const income = cents(step.inflows - step.settledInflows);
  const otherOutflows = cents(step.outflows - parts.settled - closing);
  const left = cents(ceiling - current);
  const daysToClose = Math.max(...next.statements.map((o) => o.daysToClose));
  const stopped = Math.max(current, Math.min(closing, ceiling));

  const lines = statementLines(s, holidaysByYear);
  const previousBalance = cents(ceiling - income + otherOutflows);
  const monthStart = steps[index - 1]?.endBalance ?? balanceToday(s, today, holidaysByYear);
  return {
    type: 'complete',
    referenceMonth: next.month,
    statements: next.statements.map((o) => ({
      ...o, current: add(...lines.filter((l) => l.cardId === o.cardId && l.referenceMonth === o.referenceMonth).map((l) => l.amount)),
    })),
    ceiling,
    ceilingParts: { income, previousBalance, otherOutflows },
    current,
    left,
    daysToClose,
    perDay: left > 0 ? cents(Math.floor(left / Math.max(1, daysToClose))) : ZERO,
    projected: estimates.cycles === 0 ? null : closing,
    dueDateShortfall: dueDateShortfall(s, today, next.month, estimates, { monthStart, debtPayments: parts.debtPayments }, holidaysByYear),
    steps,
    atCeiling: stopped === closing ? steps : withLessOutflow(steps, next.month, closing - stopped),
  };
}

function balanceToday(s: Snapshot, today: CivilDate, holidaysByYear: HolidaysByYear): Cents {
  const movements = cashMovements(s, civilDate('0001-01-01'), today, holidaysByYear);
  return add(...s.accounts.filter((a) => a.inCash).map((a) => {
    const balance = accountBalance(s, a.id, today, movements);
    return balance.ok ? balance.value : ZERO;
  }));
}

/** The worst of the due dates of the month, when it is below zero. */
function dueDateShortfall(
  s: Snapshot, today: CivilDate, month: ReferenceMonth, estimates: SpendingEstimates,
  known: { monthStart: Cents; debtPayments: Cents }, holidaysByYear: HolidaysByYear,
): Cents {
  const departure = statementDepartures(s, holidaysByYear);
  const leaving = [...estimates.cardSpending, ...statementLines(s, holidaysByYear).map((l) => ({ cardId: l.cardId, referenceMonth: l.referenceMonth, amount: ZERO }))]
    .flatMap((e) => {
      const leaves = departure(e.cardId, e.referenceMonth);
      return leaves !== null && leaves.paid === null && leaves.date > today && referenceMonthOf(leaves.date) === month ? [{ date: leaves.date, amount: e.amount }] : [];
    });
  const balances = [...new Set(leaving.map((l) => l.date))].map((dueAt) =>
    dueDateBalance(s, today, { ...known, dueAt, statementEstimate: add(...leaving.filter((l) => l.date <= dueAt).map((l) => l.amount)) }, holidaysByYear));
  return cents(Math.max(0, ...balances.map((b) => -b)));
}
