import { purchaseStatement } from '../calendar/purchase-statement';
import { referenceMonthOf, addMonths, lastValidDay } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import { generateInstallments } from '../interest/generate-installments';

import { cents } from '../types/brands';
import type { Cents, ReferenceMonth, CivilDate, Ppm } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';
import { dailySpendingForDate } from './daily-spending-for-date';
import { project } from './project';
import type { ProjectionParameters, Projection } from './project';
import type { TransactionSnapshot, InstallmentSnapshot, Snapshot } from './snapshot';

export interface SimulatedPurchase {
  amount: Cents;
  nInstallments: number;
  rate: Ppm | null;
  paymentMethod: { accountId: string } | { cardId: string };
  date: CivilDate;
}

/**
 * `maxDailySpendingForExitMonth`: the highest daily spending that still keeps the exit in the scenario's exit month
 * BEFORE the purchase (null if the current scenario has no exit).
 */
export interface ScenarioSummary {
  exitMonth: ReferenceMonth | null;
  maxDailySpendingForExitMonth: Cents | null;
  negativeCashMonths: ReferenceMonth[];
}

/** First month that the purchase leaves short, or shorter: how much is missing in it with the purchase and without it (0 = it was fine). */
export interface PurchaseShortfall {
  referenceMonth: ReferenceMonth;
  amount: Cents;
  amountBefore: Cents;
}

export const ID_SIMULATED_PURCHASE = 'simulation';

/**
 * Snapshot with the virtual purchase. No math of its own: installments by `generateInstallments`, statement by `purchaseStatement`.
 * On the card, installments fall on the statements; on an account, the 1st installment is due on the `date` and the rest on the same day of the following months.
 */
export function applySimulatedPurchase(s: Snapshot, c: SimulatedPurchase): Snapshot {
  const holidays = nationalBankHolidays;
  const base = {
    id: ID_SIMULATED_PURCHASE, type: 'expense' as const, date: c.date, destinationAccountId: null, statementId: null, debtId: null,
    billId: null, referenceMonth: null, incomeId: null, receivableId: null, reversedId: null, nInstallments: c.nInstallments,
    source: 'simulation', externalId: null, description: 'Compra simulada', category: null, counterpart: null,
  };

  if ('cardId' in c.paymentMethod) {
    const cardId = c.paymentMethod.cardId;
    const card = s.cards.find((x) => x.id === cardId);
    if (!card) throw new Error('Simulation card does not exist in the snapshot');
    const statement = purchaseStatement(c.date, card, s.statements.filter((f) => f.cardId === cardId), holidays);
    const generated = generateInstallments({ total: c.amount, n: c.nInstallments, rate: c.rate, firstReferenceMonth: statement.referenceMonth });
    const transaction: TransactionSnapshot = { ...base, amount: c.amount, totalAmount: generated.totalAmount, accountId: null, cardId };
    const installments: InstallmentSnapshot[] = generated.installments.map((p) => ({
      transactionId: ID_SIMULATED_PURCHASE, number: p.number, total: p.total, amount: p.amount, statementId: null, dueAt: null, referenceMonth: p.referenceMonth,
    }));
    return { ...s, transactions: [...s.transactions, transaction], installments: [...s.installments, ...installments] };
  }

  const accountId = c.paymentMethod.accountId;
  const generated = generateInstallments({ total: c.amount, n: c.nInstallments, rate: c.rate, firstReferenceMonth: referenceMonthOf(c.date) });
  const transaction: TransactionSnapshot = { ...base, amount: c.amount, totalAmount: generated.totalAmount, accountId, cardId: null };
  if (c.nInstallments === 1) return { ...s, transactions: [...s.transactions, transaction] };
  const day = Number(c.date.slice(8, 10));
  const installments: InstallmentSnapshot[] = generated.installments.map((p) => ({
    transactionId: ID_SIMULATED_PURCHASE, number: p.number, total: p.total, amount: p.amount, statementId: null,
    dueAt: p.number === 1 ? c.date : lastValidDay(addMonths(referenceMonthOf(c.date), p.number - 1), day), referenceMonth: p.referenceMonth,
  }));
  return { ...s, transactions: [...s.transactions, transaction], installments: [...s.installments, ...installments] };
}

function negativeCashMonths(p: Extract<Projection, { type: 'complete' }>): ReferenceMonth[] {
  return p.steps.filter((d) => d.alerts.includes('negative_cash')).map((d) => d.referenceMonth);
}

type CompleteProjection = Extract<Projection, { type: 'complete' }>;

function purchaseShortfall(before: CompleteProjection, after: CompleteProjection): PurchaseShortfall | null {
  const cashBefore = new Map(before.steps.map((d) => [d.referenceMonth, d.monthEndCash]));
  for (const { referenceMonth, monthEndCash } of after.steps) {
    const amountBefore = Math.max(0, -(cashBefore.get(referenceMonth) ?? 0));
    if (-monthEndCash > amountBefore) return { referenceMonth, amount: cents(-monthEndCash), amountBefore: cents(amountBefore) };
  }
  return null;
}

function differenceInMonths(de: ReferenceMonth, until: ReferenceMonth): number {
  const index = (c: ReferenceMonth) => Number(c.slice(0, 4)) * 12 + Number(c.slice(5, 7));
  return index(until) - index(de);
}

/** `project(snapshot + virtual purchase)` compared with `project(snapshot)`. Writes nothing. */
export function simulatePurchase(
  s: Snapshot,
  today: CivilDate,
  p: ProjectionParameters,
  c: SimulatedPurchase,
): Result<{ before: ScenarioSummary; after: ScenarioSummary; deltaMonths: number | null; shortfall: PurchaseShortfall | null }, 'incomplete'> {
  const snapshotAfter = applySimulatedPurchase(s, c);
  const before = project(s, today, p);
  const after = project(snapshotAfter, today, p);
  if (before.type === 'incomplete' || after.type === 'incomplete') return failure('incomplete');

  const withoutSpending: Omit<ProjectionParameters, 'dailySpending'> =
    p.horizonMonths === undefined
      ? { surplusStrategy: p.surplusStrategy }
      : { surplusStrategy: p.surplusStrategy, horizonMonths: p.horizonMonths };
  const limit = (snapshot: Snapshot): Cents | null => {
    if (before.exitMonth === null) return null;
    const r = dailySpendingForDate(snapshot, today, before.exitMonth, withoutSpending);
    return r.ok ? r.value : null;
  };
  const summary = (proj: typeof before, snapshot: Snapshot): ScenarioSummary => ({
    exitMonth: proj.exitMonth,
    maxDailySpendingForExitMonth: limit(snapshot),
    negativeCashMonths: negativeCashMonths(proj),
  });

  const deltaMonths = before.exitMonth !== null && after.exitMonth !== null ? differenceInMonths(before.exitMonth, after.exitMonth) : null;
  return ok({ before: summary(before, s), after: summary(after, snapshotAfter), deltaMonths, shortfall: purchaseShortfall(before, after) });
}

