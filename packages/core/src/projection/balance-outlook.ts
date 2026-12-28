import { referenceMonthOf } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import type { SpendingEstimates } from '../statement/spending-pace';
import { statementDepartures } from '../statement/statement-departures';
import { statementBreakdown } from '../statement/statement-breakdown';
import { overdueStatements } from '../statement/unpaid-statements';
import { ZERO, add, cents } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';
import { anchorDate } from './balances';
import { calculatedStatements } from './effects';
import { project } from './project';
import type { PendingItem, Step } from './project';
import type { HolidaysByYear, Snapshot } from './snapshot';

/** What makes up the month's outflows. They always add up to `outflows`. */
export interface OutflowParts {
  /** Already inside the balance the user reported (current month only). */
  settled: Cents;
  bills: Cents;
  cardSpending: Cents;
  installments: Cents;
  thirdParties: Cents;
  /** Estimate: always shown as such. */
  cardEstimate: Cents;
  /** Estimate of what leaves the account outside the card (Pix, debit). */
  accountEstimate: Cents;
  debtPayments: Cents;
  other: Cents;
}

export interface OutlookStep {
  referenceMonth: ReferenceMonth;
  inflows: Cents;
  outflows: Cents;
  endBalance: Cents;
  /** Part of `inflows` already inside the reported balance (current month only). */
  settledInflows: Cents;
  parts: OutflowParts;
}

export type BalanceOutlook = { type: 'complete'; steps: OutlookStep[] } | { type: 'incomplete'; pendingItems: PendingItem[] };

export const OUTLOOK_MONTHS = 12;

function totalsByMonth(entries: readonly { month: ReferenceMonth; amount: Cents }[]): Map<ReferenceMonth, Cents> {
  const totals = new Map<ReferenceMonth, Cents>();
  for (const { month, amount } of entries) totals.set(month, add(totals.get(month) ?? ZERO, amount));
  return totals;
}

/** Takes `amount` out of a statement: the user's own spending first, then the installments, then what belongs to others. */
function takeFrom(statement: Remaining, amount: number): Remaining {
  const spending = Math.min(amount, Math.max(0, statement.spending));
  const installments = Math.min(amount - spending, Math.max(0, statement.installments));
  const thirdParties = Math.min(amount - spending - installments, Math.max(0, statement.thirdParties));
  return { spending, installments, thirdParties };
}

interface Remaining {
  spending: number;
  installments: number;
  thirdParties: number;
}

/** Installments, third parties and estimates in the month they leave the cash, without what the reported balance already has. */
function cardOutflows(s: Snapshot, today: CivilDate, estimates: SpendingEstimates, holidaysByYear: HolidaysByYear) {
  const departure = statementDepartures(s, holidaysByYear);
  const anchorOf = new Map(s.accounts.filter((a) => a.inCash).map((a) => [a.id, anchorDate(s, a.id, today)]));
  const accountOf = new Map(s.cards.map((c) => [c.id, c.paymentAccountId]));
  const leavesCash = (accountId: string | null | undefined, date: CivilDate): boolean => {
    const anchor = accountId ? anchorOf.get(accountId) : undefined;
    return anchor !== undefined && anchor !== null && date > anchor;
  };

  const overdue = new Set(overdueStatements(s, today, holidaysByYear).map((f) => f.statementId));
  const known = calculatedStatements(s, holidaysByYear).flatMap((statement) => {
    const { cardId, referenceMonth, statementId, total, lines } = statement;
    const leaves = departure(cardId, referenceMonth);
    if (leaves === null) return [];
    const payments = s.transactions
      .filter((t) => t.type === 'statement_payment' && statementId !== null && t.statementId === statementId)
      .map((t) => ({ date: t.date, accountId: t.accountId, amount: t.totalAmount as number, overdue: false }))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    const rest = leaves.paid === null ? [{ date: leaves.date, accountId: accountOf.get(cardId) ?? null, amount: Math.max(0, total - leaves.advance), overdue: overdue.has(statementId) }] : [];

    const breakdown = statementBreakdown(lines);
    const remaining: Remaining = { spending: breakdown.spending, installments: breakdown.installments, thirdParties: breakdown.thirdPartyTotal };
    return [...payments, ...rest].flatMap(({ date, accountId, amount, overdue: stillLeaves }) => {
      const taken = takeFrom(remaining, amount);
      remaining.spending -= taken.spending;
      remaining.installments -= taken.installments;
      remaining.thirdParties -= taken.thirdParties;
      return stillLeaves || leavesCash(accountId, date) ? [{ month: referenceMonthOf(date), taken }] : [];
    });
  });
  return {
    installments: totalsByMonth(known.map((k) => ({ month: k.month, amount: cents(k.taken.installments) }))),
    thirdParties: totalsByMonth(known.map((k) => ({ month: k.month, amount: cents(k.taken.thirdParties) }))),
    estimates: totalsByMonth(estimates.cardSpending.flatMap((e) => {
      const leaves = departure(e.cardId, e.referenceMonth);
      const counts = leaves !== null && leaves.paid === null && leavesCash(accountOf.get(e.cardId), leaves.date);
      return counts ? [{ month: referenceMonthOf(leaves.date), amount: e.amount }] : [];
    })),
  };
}

/**
 * RUNNING BALANCE: each month starts from the balance of the previous one. Built on `project`, with three differences:
 * the surplus stays in the balance (it is not used on debts), promised money does not enter even with an agreed date,
 * and card and account spending are estimated by `estimates` instead of a daily amount.
 */
export function balanceOutlook(
  s: Snapshot, today: CivilDate, estimates: SpendingEstimates, months: number = OUTLOOK_MONTHS, holidaysByYear: HolidaysByYear = nationalBankHolidays,
): BalanceOutlook {
  const projection = project({ ...s, receivables: [] }, today, { dailySpending: ZERO, surplusStrategy: 'keep', horizonMonths: months }, holidaysByYear);
  if (projection.type === 'incomplete') return projection;

  const card = cardOutflows(s, today, estimates, holidaysByYear);
  const account = totalsByMonth(estimates.accountSpending.map((e) => ({ month: e.referenceMonth, amount: e.amount })));
  let estimated = 0;
  const steps = projection.steps.map((step: Step): OutlookStep => {
    const month = step.referenceMonth;
    const [installments, thirdParties] = [card.installments.get(month) ?? ZERO, card.thirdParties.get(month) ?? ZERO];
    const parts: OutflowParts = {
      settled: step.settledOutflows,
      bills: step.bills,
      cardSpending: cents(step.paidStatements - installments - thirdParties),
      installments,
      thirdParties,
      cardEstimate: card.estimates.get(month) ?? ZERO,
      accountEstimate: account.get(month) ?? ZERO,
      debtPayments: step.debtPayments,
      other: step.otherOutflows,
    };
    estimated += parts.cardEstimate + parts.accountEstimate;
    return {
      referenceMonth: month,
      inflows: add(step.inflows, step.settledInflows),
      outflows: add(...Object.values(parts) as Cents[]),
      endBalance: cents(step.monthEndCash - estimated),
      settledInflows: step.settledInflows,
      parts,
    };
  });
  return { type: 'complete', steps };
}
