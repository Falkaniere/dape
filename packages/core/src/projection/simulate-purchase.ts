import { purchaseInvoice } from '../calendar/purchase-invoice';
import { periodOf, addMonths, lastDayValid } from '../calendar/dates';
import { holidaysBankingNational } from '../calendar/holidays';
import { generateInstallments } from '../interest/generate-installments';

import type { Cents, Period, DateCivil, Ppm } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';
import { spendingDailyForDate } from './spending-daily-for-date';
import { project } from './project';
import type { ParametersProjection, Projection } from './project';
import type { EntrySnapshot, InstallmentSnapshot, Snapshot } from './snapshot';

export interface PurchaseSimulated {
  value: Cents;
  nInstallments: number;
  rate: Ppm | null;
  method: { accountId: string } | { cardId: string };
  date: DateCivil;
}

/**
 * `spendingDailyMaxForExitMonth`: the greatest daily spending that still keeps the exit in the scenario's exit month
 * BEFORE the purchase (null if the current scenario has no exit).
 */
export interface SummaryScenario {
  exitMonth: Period | null;
  spendingDailyMaxForExitMonth: Cents | null;
  monthsCashNegative: Period[];
}

export const ID_PURCHASE_SIMULATED = 'simulation';

/**
 * Snapshot with the virtual purchase. No math of its own: installments by `generateInstallments`, invoice by `purchaseInvoice`.
 * On a card, the installments fall on the invoices; on an account, the 1st installment is due on `date` and the others on the same day of the following months.
 */
export function applyPurchaseSimulated(s: Snapshot, c: PurchaseSimulated): Snapshot {
  const holidays = holidaysBankingNational;
  const base = {
    id: ID_PURCHASE_SIMULATED, type: 'expense' as const, date: c.date, accountDestinationId: null, invoiceId: null, debtId: null,
    commitmentId: null, period: null, incomeId: null, receivableId: null, reversesId: null, nInstallments: c.nInstallments,
    source: 'simulation', idExternal: null, description: 'Compra simulada',
  };

  if ('cardId' in c.method) {
    const cardId = c.method.cardId;
    const card = s.cards.find((x) => x.id === cardId);
    if (!card) throw new Error('The simulated purchase card does not exist in the snapshot');
    const invoice = purchaseInvoice(c.date, card, s.invoices.filter((f) => f.cardId === cardId), holidays);
    const generated = generateInstallments({ total: c.value, n: c.nInstallments, rate: c.rate, firstPeriod: invoice.period });
    const entry: EntrySnapshot = { ...base, value: c.value, valueTotal: generated.valueTotal, accountId: null, cardId };
    const installments: InstallmentSnapshot[] = generated.installments.map((p) => ({
      entryId: ID_PURCHASE_SIMULATED, number: p.number, total: p.total, value: p.value, invoiceId: null, dueAt: null, period: p.period,
    }));
    return { ...s, entries: [...s.entries, entry], installments: [...s.installments, ...installments] };
  }

  const accountId = c.method.accountId;
  const generated = generateInstallments({ total: c.value, n: c.nInstallments, rate: c.rate, firstPeriod: periodOf(c.date) });
  const entry: EntrySnapshot = { ...base, value: c.value, valueTotal: generated.valueTotal, accountId, cardId: null };
  if (c.nInstallments === 1) return { ...s, entries: [...s.entries, entry] };
  const day = Number(c.date.slice(8, 10));
  const installments: InstallmentSnapshot[] = generated.installments.map((p) => ({
    entryId: ID_PURCHASE_SIMULATED, number: p.number, total: p.total, value: p.value, invoiceId: null,
    dueAt: p.number === 1 ? c.date : lastDayValid(addMonths(periodOf(c.date), p.number - 1), day), period: p.period,
  }));
  return { ...s, entries: [...s.entries, entry], installments: [...s.installments, ...installments] };
}

function monthsCashNegative(p: Extract<Projection, { type: 'complete' }>): Period[] {
  return p.steps.filter((d) => d.alerts.includes('cash_negative')).map((d) => d.period);
}

function differenceInMonths(de: Period, until: Period): number {
  const index = (c: Period) => Number(c.slice(0, 4)) * 12 + Number(c.slice(5, 7));
  return index(until) - index(de);
}

/** `project(snapshot + virtual purchase)` compared with `project(snapshot)`. Writes nothing. */
export function simulatePurchase(
  s: Snapshot,
  today: DateCivil,
  p: ParametersProjection,
  c: PurchaseSimulated,
): Result<{ before: SummaryScenario; after: SummaryScenario; deltaMonths: number | null }, 'incomplete'> {
  const snapshotAfter = applyPurchaseSimulated(s, c);
  const before = project(s, today, p);
  const after = project(snapshotAfter, today, p);
  if (before.type === 'incomplete' || after.type === 'incomplete') return failure('incomplete');

  const withoutSpending: Omit<ParametersProjection, 'spendingDaily'> =
    p.horizonMonths === undefined
      ? { strategySurplus: p.strategySurplus }
      : { strategySurplus: p.strategySurplus, horizonMonths: p.horizonMonths };
  const limit = (snapshot: Snapshot): Cents | null => {
    if (before.exitMonth === null) return null;
    const r = spendingDailyForDate(snapshot, today, before.exitMonth, withoutSpending);
    return r.ok ? r.value : null;
  };
  const summary = (proj: typeof before, snapshot: Snapshot): SummaryScenario => ({
    exitMonth: proj.exitMonth,
    spendingDailyMaxForExitMonth: limit(snapshot),
    monthsCashNegative: monthsCashNegative(proj),
  });

  const deltaMonths = before.exitMonth !== null && after.exitMonth !== null ? differenceInMonths(before.exitMonth, after.exitMonth) : null;
  return ok({ before: summary(before, s), after: summary(after, snapshotAfter), deltaMonths });
}

