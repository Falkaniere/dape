import { referenceMonthOf } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import type { SpendingEstimates } from '../statement/spending-pace';
import { statementDepartures } from '../statement/statement-departures';
import { statementBreakdown } from '../statement/statement-breakdown';
import { statementLines } from '../statement/statement-lines';
import type { StatementLine } from '../statement/statement-lines';
import { ZERO, add, cents } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';
import { anchorDate } from './balances';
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

/** Statement lines and card estimates in the month they leave the account, without what the reported balance already has. */
function cardOutflows(s: Snapshot, today: CivilDate, estimates: SpendingEstimates, holidaysByYear: HolidaysByYear) {
  const departure = statementDepartures(s, holidaysByYear);
  const cash = new Set(s.accounts.filter((a) => a.inCash).map((a) => a.id));
  const anchorOfCard = new Map(s.cards.filter((c) => cash.has(c.paymentAccountId)).map((c) => [c.id, anchorDate(s, c.paymentAccountId, today)]));
  const leaving = (cardId: string, month: ReferenceMonth) => {
    const anchor = anchorOfCard.get(cardId) ?? null;
    const leaves = departure(cardId, month);
    return anchor === null || leaves === null || leaves.date <= anchor ? null : { month: referenceMonthOf(leaves.date), paid: leaves.paid };
  };

  const statements = new Map<string, StatementLine[]>();
  for (const l of statementLines(s, holidaysByYear)) {
    const key = `${l.cardId}|${l.referenceMonth}`;
    statements.set(key, [...(statements.get(key) ?? []), l]);
  }
  const known = [...statements.values()].flatMap((lines) => {
    const [first] = lines;
    const leaves = first ? leaving(first.cardId, first.referenceMonth) : null;
    const breakdown = statementBreakdown(lines);
    // A payment that differs from the statement cannot be split by line: it stays whole in the card spending.
    return leaves === null || (leaves.paid !== null && leaves.paid !== breakdown.total) ? [] : [{ month: leaves.month, breakdown }];
  });
  return {
    installments: totalsByMonth(known.map((k) => ({ month: k.month, amount: k.breakdown.installments }))),
    thirdParties: totalsByMonth(known.map((k) => ({ month: k.month, amount: k.breakdown.thirdPartyTotal }))),
    estimates: totalsByMonth(estimates.cardSpending.flatMap((e) => {
      const leaves = leaving(e.cardId, e.referenceMonth);
      return leaves === null || leaves.paid !== null ? [] : [{ month: leaves.month, amount: e.amount }];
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
