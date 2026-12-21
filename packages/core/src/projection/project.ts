import { lastDay, periodOf, daysInMonth, daysRemainingInMonth, addMonths } from '../calendar/dates';
import { holidaysBankingNational } from '../calendar/holidays';
import { monthReceivable } from '../occurrences/receivable';
import { occurrenceCommitment } from '../occurrences/commitments';
import type { PaymentCommitment } from '../occurrences/commitments';
import { monthIncome } from '../occurrences/incomes';
import type { Receipt } from '../occurrences/incomes';
import { applyInterestMonth } from '../interest/apply-interest-month';
import { cents, dateCivil } from '../types/brands';
import type { Cents, Period, DateCivil, Ppm } from '../types/brands';
import { allocateSurplus } from './allocate-surplus';
import { cashMovements } from './effects';
import type { Movement } from './effects';
import { accountBalance, debtBalance } from './balances';
import type { HolidaysByYear, Snapshot } from './snapshot';

/**
 * MONTH-BY-MONTH PROJECTION. Conventions (summary; details in docs/plano.md §4):
 * - Cash(m) = Σ balances (anchor + movements) of the `entersInCash` accounts on the last day of m
 *              + accumulated projected flow (incomes, receivables, commitments, daily spending, debt payments).
 * - Position(m) = Σ balances of the `entersInPosition` accounts + accumulated projected flow
 *                − invoices and account installments that will still leave after m − debt balance.
 * - The projected flow only considers dates after the oldest anchor of the cash accounts (before that the
 *   provided balance already contains it). Unconfirmed income never enters.
 * - Missing data (an account without a balance, etc.) returns `incomplete` with the pending items, never a guess.
 * - Contract extension: `Step.otherOutflows` (cash expenses, account installments, transfers out)
 *   closes conservation P3.
 */

export interface ParametersProjection {
  spendingDaily: Cents;
  strategySurplus: 'avalanche' | 'manual_order';
  horizonMonths?: number;
}

export type Alert = 'cash_negative' | 'debt_grows' | 'income_divergent';

export interface Step {
  period: Period;
  cashEndMonth: Cents;
  positionEndMonth: Cents;
  inputs: Cents;
  commitments: Cents;
  invoicesPaid: Cents;
  paymentsDebt: Cents;
  interestDebt: Cents;
  spendingDailyTotal: Cents;
  otherOutflows: Cents;
  surplus: Cents;
  alerts: Alert[];
}

export interface Pending {
  type: 'account_without_balance' | 'debt_without_balance' | 'debt_without_rate' | 'debt_without_payment';
  id: string;
  description: string;
}

export type Projection =
  | { type: 'complete'; steps: Step[]; exitMonth: Period | null; noExitReason?: 'debt_grows' | 'horizon' }
  | { type: 'incomplete'; pendings: Pending[] };

const HORIZON_DEFAULT = 120;
const OBLIGATIONS_FUTURE_SLACK = 130; // months beyond the horizon to see long installments

function holidaysInCache(base: HolidaysByYear): HolidaysByYear {
  const cache = new Map<number, ReadonlySet<DateCivil>>();
  return (year) => {
    const saved = cache.get(year);
    if (saved) return saved;
    const computed = base(year);
    cache.set(year, computed);
    return computed;
  };
}

function yearHolidaysAndNext(holidaysByYear: HolidaysByYear, comp: Period): ReadonlySet<DateCivil> {
  const year = Number(comp.slice(0, 4));
  return new Set<DateCivil>([...holidaysByYear(year), ...holidaysByYear(year + 1)]);
}

function anchorMoreRecentUntil(s: Snapshot, accountId: string, until: DateCivil): DateCivil | null {
  let best: DateCivil | null = null;
  for (const a of s.balancesProvided) {
    if (a.accountId === accountId && a.date <= until && (best === null || a.date > best)) best = a.date;
  }
  return best;
}

function debtActive(d: Snapshot['debts'][number], today: DateCivil): boolean {
  return d.settledAt === null || d.settledAt > today;
}

function raisePendings(s: Snapshot, today: DateCivil): Pending[] {
  const pendings: Pending[] = [];
  for (const account of s.accounts) {
    if (!account.entersInCash && !account.entersInPosition) continue;
    if (anchorMoreRecentUntil(s, account.id, today) === null) {
      pendings.push({ type: 'account_without_balance', id: account.id, description: `Qual é o saldo de ${account.name}?` });
    }
  }
  for (const d of s.debts.filter((x) => debtActive(x, today))) {
    if (!debtBalance(s, d.id, today).ok) {
      pendings.push({ type: 'debt_without_balance', id: d.id, description: `Qual é o saldo de ${d.description}?` });
    }
    if (d.rate === null) {
      pendings.push({ type: 'debt_without_rate', id: d.id, description: `Qual é a taxa de juros de ${d.description}?` });
    }
    if (d.paymentPlanned === null) {
      pendings.push({ type: 'debt_without_payment', id: d.id, description: `Quanto você planeja pagar por mês em ${d.description}?` });
    }
  }
  return pendings.sort((a, b) => (a.type + a.id < b.type + b.id ? -1 : 1));
}

function commitmentsPayments(s: Snapshot): PaymentCommitment[] {
  return s.entries.flatMap((l) =>
    l.commitmentId !== null && l.period !== null ? [{ commitmentId: l.commitmentId, period: l.period }] : [],
  );
}

function incomesReceipts(s: Snapshot): Receipt[] {
  return s.entries.flatMap((l) =>
    l.type === 'revenue' && l.incomeId !== null && l.period !== null
      ? [{ incomeId: l.incomeId, period: l.period, value: l.valueTotal, date: l.date }]
      : [],
  );
}

/** Maximum balance the core accepts simulating: above this the debt is absurd and stops earning interest. */
const BALANCE_MAX_SIMULATED = 1_000_000_000_000_000;

interface StateDebt {
  id: string;
  rate: Ppm;
  planned: number;
  priority: number;
  balanceInitial: number;
  balance: number;
}

function debtsStates(s: Snapshot, today: DateCivil): StateDebt[] {
  return s.debts
    .filter((d) => debtActive(d, today))
    .flatMap((d) => {
      const balance = debtBalance(s, d.id, today);
      if (!balance.ok || d.rate === null || d.paymentPlanned === null) return [];
      const initial = Math.max(0, balance.value);
      return [{ id: d.id, rate: d.rate, planned: d.paymentPlanned, priority: d.priority, balanceInitial: initial, balance: initial }];
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Real debt payments per (debt, month): the month's total and the part dated after today. */
function debtsPaymentsReal(s: Snapshot, today: DateCivil): Map<string, { month: number; future: number }> {
  const map = new Map<string, { month: number; future: number }>();
  for (const l of s.entries) {
    if (l.type !== 'payment_debt' || l.debtId === null) continue;
    const key = `${l.debtId}|${periodOf(l.date)}`;
    const current = map.get(key) ?? { month: 0, future: 0 };
    current.month += l.valueTotal;
    if (l.date > today) current.future += l.valueTotal;
    map.set(key, current);
  }
  return map;
}

interface MonthFlow {
  incomesProjected: number;
  incomeDivergent: boolean;
  receivable: number;
  commitments: number;
  spending: number;
}

export function project(
  s: Snapshot,
  today: DateCivil,
  p: ParametersProjection,
  holidaysByYearBase: HolidaysByYear = holidaysBankingNational,
): Projection {
  const pendings = raisePendings(s, today);
  if (pendings.length > 0) return { type: 'incomplete', pendings };

  const holidaysByYear = holidaysInCache(holidaysByYearBase);
  const horizon = p.horizonMonths ?? HORIZON_DEFAULT;
  const compToday = periodOf(today);
  const periods = Array.from({ length: horizon }, (_, k) => addMonths(compToday, k));
  const endOf = periods.map((c) => lastDay(c));

  // Only anchors up to today count: the future is projection.
  const anchored: Snapshot = { ...s, balancesProvided: s.balancesProvided.filter((a) => a.date <= today) };
  const cashAccounts = s.accounts.filter((c) => c.entersInCash);
  const positionAccounts = s.accounts.filter((c) => c.entersInPosition);
  const anchorOf = new Map(
    s.accounts.map((c) => [c.id, anchorMoreRecentUntil(s, c.id, today)] as const),
  );
  const cashAnchorDates = cashAccounts.flatMap((c) => anchorOf.get(c.id) ?? []);
  const dateBase: DateCivil = cashAnchorDates.length > 0 ? cashAnchorDates.reduce((a, b) => (a < b ? a : b)) : today;

  const movementsLimit = lastDay(addMonths(compToday, horizon + OBLIGATIONS_FUTURE_SLACK));
  const movements = cashMovements(anchored, dateCivil('0001-01-01'), movementsLimit, holidaysByYear);

  const balanceInEnd = (accountId: string, k: number): number => {
    const r = accountBalance(anchored, accountId, endOf[k] as DateCivil, movements);
    return r.ok ? r.value : 0;
  };

  // Movements classified by month (from today's month); only those after the account's anchor count.
  const inCash = new Set(cashAccounts.map((c) => c.id));
  const monthIndex = new Map(periods.map((c, k) => [c, k] as const));
  const byMonth = periods.map(() => ({ inputs: 0, invoices: 0, debts: 0, other: 0 }));
  const obligationsByMonth = periods.map(() => 0); // invoices and account installments leaving in each month
  let horizonObligationsBeyond = 0;
  for (const m of movements) {
    const anchor = anchorOf.get(m.accountId);
    if (anchor === undefined || anchor === null || m.date <= anchor) continue;
    const k = monthIndex.get(periodOf(m.date));
    const isObligation = m.category === 'invoice' || m.category === 'installment_account';
    if (isObligation && k !== undefined) obligationsByMonth[k] = (obligationsByMonth[k] as number) + m.value;
    if (isObligation && k === undefined && m.date > (endOf[horizon - 1] as DateCivil)) horizonObligationsBeyond += m.value;
    if (k !== undefined && inCash.has(m.accountId)) classify(m, byMonth[k] as (typeof byMonth)[number]);
  }
  // obligationsAfter[k] = Σ (negative) of the invoice/installment movements dated after the end of month k.
  const obligationsAfter = periods.map(() => 0);
  let accumulated = horizonObligationsBeyond;
  for (let k = horizon - 1; k >= 0; k--) {
    obligationsAfter[k] = accumulated;
    accumulated += obligationsByMonth[k] as number;
  }

  const payments = commitmentsPayments(s);
  const receipts = incomesReceipts(s);
  const monthFlow = (k: number): MonthFlow => {
    const comp = periods[k] as Period;
    const holidays = yearHolidaysAndNext(holidaysByYear, comp);
    let incomesProjected = 0;
    let incomeDivergent = false;
    for (const r of s.incomes) {
      const dm = monthIncome(r, comp, receipts);
      if (dm === null) continue;
      if (dm.divergence !== null) incomeDivergent = true;
      if (dm.source !== 'received' && dm.date > dateBase) incomesProjected += dm.value;
    }
    const receivable = monthReceivable(s.receivable, comp).reduce((t, i) => (i.date > dateBase ? t + i.value : t), 0);
    let commitments = 0;
    for (const c of s.commitments) {
      const o = occurrenceCommitment(c, comp, payments, holidays);
      if (o !== null && !o.paid && o.due > dateBase) commitments += o.value;
    }
    const days = k === 0 ? daysRemainingInMonth(today) : daysInMonth(comp);
    return { incomesProjected, incomeDivergent, receivable, commitments, spending: p.spendingDaily * days };
  };

  const debts = debtsStates(s, today);
  const paymentsReal = debtsPaymentsReal(s, today);
  const debtsBalanceInitial = debts.reduce((t, d) => t + d.balanceInitial, 0);

  /** Interest → future real payment → remaining planned payment, per debt. The surplus allocation comes afterwards. */
  const advanceDebtsUntilPlanned = (comp: Period): { interest: number; planned: number; start: number[] } => {
    let interest = 0;
    let planned = 0;
    const start: number[] = [];
    for (const d of debts) {
      start.push(d.balance);
      const yields = d.balance > BALANCE_MAX_SIMULATED ? { balance: d.balance, interest: 0 } : applyInterestMonth(cents(d.balance), d.rate);
      const real = paymentsReal.get(`${d.id}|${comp}`) ?? { month: 0, future: 0 };
      const afterReal = yields.balance - Math.min(real.future, yields.balance);
      const duePlanned = Math.min(Math.max(0, d.planned - real.month), afterReal);
      d.balance = afterReal - duePlanned;
      interest += yields.interest;
      planned += duePlanned;
    }
    return { interest, planned, start };
  };

  const steps: Step[] = [];
  let flowAccumulated = 0;
  let exitMonth: Period | null = null;
  for (let k = 0; k < horizon; k++) {
    const comp = periods[k] as Period;
    const f = monthFlow(k);
    const month = byMonth[k] as (typeof byMonth)[number];
    const d = advanceDebtsUntilPlanned(comp);

    const inputs = month.inputs + f.incomesProjected + f.receivable;
    const outflows = f.commitments + month.invoices + month.debts + d.planned + month.other + f.spending;
    const surplus = inputs - outflows;
    // Only the projected flow enters the accumulation: the movements are already in the balances (anchor + entries).
    flowAccumulated += f.incomesProjected + f.receivable - f.commitments - f.spending - d.planned;

    const cashAccountsBalances = cashAccounts.reduce((t, c) => t + balanceInEnd(c.id, k), 0);
    const allocationCashBefore = cashAccountsBalances + flowAccumulated;
    const debtsTotal = debts.reduce((t, x) => t + x.balance, 0);
    const available = Math.min(surplus, allocationCashBefore, debtsTotal);
    const allocations = available > 0
      ? allocateSurplus(cents(available), debts.map((x) => ({ id: x.id, balance: cents(x.balance), rate: x.rate, priority: x.priority })), p.strategySurplus)
      : [];
    let allocated = 0;
    for (const a of allocations) {
      const target = debts.find((x) => x.id === a.id);
      if (target) target.balance -= a.value;
      allocated += a.value;
    }
    flowAccumulated -= allocated;

    const debtsBalance = debts.reduce((t, x) => t + x.balance, 0);
    const cash = cashAccountsBalances + flowAccumulated;
    const position =
      positionAccounts.reduce((t, c) => t + balanceInEnd(c.id, k), 0) + flowAccumulated + (obligationsAfter[k] as number) - debtsBalance;

    const alerts: Alert[] = [];
    if (cash < 0) alerts.push('cash_negative');
    if (debts.some((x, i) => x.balance > (d.start[i] as number))) alerts.push('debt_grows');
    if (f.incomeDivergent) alerts.push('income_divergent');
    if (exitMonth === null && position >= 0) exitMonth = comp;

    steps.push({
      period: comp,
      cashEndMonth: cents(cash),
      positionEndMonth: cents(position),
      inputs: cents(inputs),
      commitments: cents(f.commitments),
      invoicesPaid: cents(month.invoices),
      paymentsDebt: cents(month.debts + d.planned + allocated),
      interestDebt: cents(d.interest),
      spendingDailyTotal: cents(f.spending),
      otherOutflows: cents(month.other),
      surplus: cents(surplus),
      alerts,
    });
  }

  if (exitMonth !== null) return { type: 'complete', steps, exitMonth };
  const debtsBalanceFinal = debts.reduce((t, x) => t + x.balance, 0);
  const noExitReason = debtsBalanceFinal > debtsBalanceInitial ? 'debt_grows' : 'horizon';
  return { type: 'complete', steps, exitMonth, noExitReason };
}

function classify(m: Movement, month: { inputs: number; invoices: number; debts: number; other: number }): void {
  switch (m.category) {
    case 'invoice':
      month.invoices -= m.value;
      return;
    case 'payment_debt':
      month.debts -= m.value;
      return;
    case 'installment_account':
      month.other -= m.value;
      return;
    case 'other':
      if (m.value >= 0) month.inputs += m.value;
      else month.other -= m.value;
  }
}
