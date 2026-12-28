import { lastDay, referenceMonthOf, daysInMonth, remainingDaysInMonth, addMonths } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import { monthReceivables } from '../occurrences/receivables';
import { billOccurrence } from '../occurrences/bills';
import type { BillPayment } from '../occurrences/bills';
import { monthIncome } from '../occurrences/incomes';
import type { Receipt } from '../occurrences/incomes';
import { applyMonthInterest } from '../interest/apply-month-interest';
import { cents, civilDate } from '../types/brands';
import type { Cents, ReferenceMonth, CivilDate, Ppm } from '../types/brands';
import { allocateSurplus } from './allocate-surplus';
import type { SurplusStrategy } from './allocate-surplus';
import { cashMovements } from './effects';
import type { Movement } from './effects';
import { accountBalance, anchorDate, debtBalance } from './balances';
import { overdueStatements } from '../statement/unpaid-statements';
import type { HolidaysByYear, Snapshot } from './snapshot';

/**
 * MONTH-BY-MONTH PROJECTION. Conventions (summary; details in docs/plan.md §4):
 * - Cash(m) = Σ balances (anchor + movements) of the `inCash` accounts on the last day of m
 *              + accumulated projected flow (incomes, receivables, bills, daily spending, debt payments).
 * - Position(m) = Σ balances of the `inPosition` accounts + accumulated projected flow
 *                − statements and account installments still to leave after m − debt balances.
 * - Projected incomes and receivables only count on dates after the oldest anchor of the cash accounts (before that, the
 *   reported balance already contains them). Unconfirmed income never enters.
 * - A bill leaves the cash until it is recorded as paid, even when it was due before the anchor: only the user knows
 *   whether the reported balance already had it.
 * - `Step.settledInflows` and `Step.settledOutflows` are what the reported balance already contains of the month. They
 *   are only shown (whole month in the table): they never enter `inflows`, the surplus or the cash.
 * - Missing data (account without a balance, etc.) returns `incomplete` with the pending items, never a guess.
 * - Contract extension: `Step.otherOutflows` (paid-in-full expenses, account installments, outgoing transfers)
 *   closes the P3 conservation.
 */

export interface ProjectionParameters {
  dailySpending: Cents;
  /** `keep`: the surplus stays in the balance; debts only get their planned payment. */
  surplusStrategy: SurplusStrategy | 'keep';
  horizonMonths?: number;
}

export type Alert = 'negative_cash' | 'grows_debt' | 'divergent_income';

export interface Step {
  referenceMonth: ReferenceMonth;
  monthEndCash: Cents;
  monthEndPosition: Cents;
  inflows: Cents;
  bills: Cents;
  paidStatements: Cents;
  debtPayments: Cents;
  debtInterest: Cents;
  totalDailySpending: Cents;
  otherOutflows: Cents;
  /** Part of the month already inside the reported balance; debt payments stay out, as they do from the other months' bills. */
  settledInflows: Cents;
  settledOutflows: Cents;
  surplus: Cents;
  alerts: Alert[];
}

export interface PendingItem {
  type: 'account_without_balance' | 'debt_without_balance' | 'debt_without_rate' | 'debt_without_payment';
  id: string;
  description: string;
}

export type Projection =
  | { type: 'complete'; steps: Step[]; exitMonth: ReferenceMonth | null; noExitReason?: 'grows_debt' | 'horizonte' }
  | { type: 'incomplete'; pendingItems: PendingItem[] };

const DEFAULT_HORIZON = 120;
const FUTURE_OBLIGATIONS_SLACK = 130; // months beyond the horizon, to see long installments

function holidaysInCache(base: HolidaysByYear): HolidaysByYear {
  const cache = new Map<number, ReadonlySet<CivilDate>>();
  return (year) => {
    const stored = cache.get(year);
    if (stored) return stored;
    const calculated = base(year);
    cache.set(year, calculated);
    return calculated;
  };
}

function holidaysOfYearAndNext(holidaysByYear: HolidaysByYear, comp: ReferenceMonth): ReadonlySet<CivilDate> {
  const year = Number(comp.slice(0, 4));
  return new Set<CivilDate>([...holidaysByYear(year), ...holidaysByYear(year + 1)]);
}

function activeDebt(d: Snapshot['debts'][number], today: CivilDate): boolean {
  return d.paidOffAt === null || d.paidOffAt > today;
}

function collectPendingItems(s: Snapshot, today: CivilDate): PendingItem[] {
  const pendingItems: PendingItem[] = [];
  for (const account of s.accounts) {
    if (!account.inCash && !account.inPosition) continue;
    if (anchorDate(s, account.id, today) === null) {
      pendingItems.push({ type: 'account_without_balance', id: account.id, description: `Qual é o saldo de ${account.name}?` });
    }
  }
  for (const d of s.debts.filter((x) => activeDebt(x, today))) {
    if (!debtBalance(s, d.id, today).ok) {
      pendingItems.push({ type: 'debt_without_balance', id: d.id, description: `Qual é o saldo de ${d.description}?` });
    }
    if (d.rate === null) {
      pendingItems.push({ type: 'debt_without_rate', id: d.id, description: `Qual é a taxa de juros de ${d.description}?` });
    }
    if (d.plannedPayment === null) {
      pendingItems.push({ type: 'debt_without_payment', id: d.id, description: `Quanto você planeja pagar por mês em ${d.description}?` });
    }
  }
  return pendingItems.sort((a, b) => (a.type + a.id < b.type + b.id ? -1 : 1));
}

export function billPayments(s: Snapshot): BillPayment[] {
  return s.transactions.flatMap((l) =>
    l.billId !== null && l.referenceMonth !== null ? [{ billId: l.billId, referenceMonth: l.referenceMonth }] : [],
  );
}

export function incomeReceipts(s: Snapshot): Receipt[] {
  return s.transactions.flatMap((l) =>
    l.type === 'income' && l.incomeId !== null && l.referenceMonth !== null
      ? [{ incomeId: l.incomeId, referenceMonth: l.referenceMonth, amount: l.totalAmount, date: l.date }]
      : [],
  );
}

/** Maximum balance the core accepts to simulate: above it the debt is absurd and stops accruing interest. */
const SIMULATED_MAX_BALANCE = 1_000_000_000_000_000;

interface DebtState {
  id: string;
  rate: Ppm;
  planned: number;
  priority: number;
  initialBalance: number;
  balance: number;
}

function debtStates(s: Snapshot, today: CivilDate): DebtState[] {
  return s.debts
    .filter((d) => activeDebt(d, today))
    .flatMap((d) => {
      const balance = debtBalance(s, d.id, today);
      if (!balance.ok || d.rate === null || d.plannedPayment === null) return [];
      const initial = Math.max(0, balance.value);
      return [{ id: d.id, rate: d.rate, planned: d.plannedPayment, priority: d.priority, initialBalance: initial, balance: initial }];
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Real debt payments by (debt, month): month total and the part dated after today. */
function realDebtPayments(s: Snapshot, today: CivilDate): Map<string, { month: number; future: number }> {
  const map = new Map<string, { month: number; future: number }>();
  for (const l of s.transactions) {
    if (l.type !== 'debt_payment' || l.debtId === null) continue;
    const key = `${l.debtId}|${referenceMonthOf(l.date)}`;
    const current = map.get(key) ?? { month: 0, future: 0 };
    current.month += l.totalAmount;
    if (l.date > today) current.future += l.totalAmount;
    map.set(key, current);
  }
  return map;
}

interface MonthFlow {
  projectedIncomes: number;
  divergentIncome: boolean;
  receivables: number;
  bills: number;
  spending: number;
  settledInflows: number;
}

export function project(
  s: Snapshot,
  today: CivilDate,
  p: ProjectionParameters,
  holidaysByYearBase: HolidaysByYear = nationalBankHolidays,
): Projection {
  const pendingItems = collectPendingItems(s, today);
  if (pendingItems.length > 0) return { type: 'incomplete', pendingItems };

  const holidaysByYear = holidaysInCache(holidaysByYearBase);
  const horizon = p.horizonMonths ?? DEFAULT_HORIZON;
  const todayReferenceMonth = referenceMonthOf(today);
  const referenceMonths = Array.from({ length: horizon }, (_, k) => addMonths(todayReferenceMonth, k));
  const endOf = referenceMonths.map((c) => lastDay(c));

  // Only anchors up to today count: the future is projection.
  const anchored: Snapshot = { ...s, reportedBalances: s.reportedBalances.filter((a) => a.date <= today) };
  const cashAccounts = s.accounts.filter((c) => c.inCash);
  const positionAccounts = s.accounts.filter((c) => c.inPosition);
  const accountAnchor = new Map(
    s.accounts.map((c) => [c.id, anchorDate(s, c.id, today)] as const),
  );
  const cashAnchorDates = cashAccounts.flatMap((c) => accountAnchor.get(c.id) ?? []);
  const baseDate: CivilDate = cashAnchorDates.length > 0 ? cashAnchorDates.reduce((a, b) => (a < b ? a : b)) : today;

  const movementsLimit = lastDay(addMonths(todayReferenceMonth, horizon + FUTURE_OBLIGATIONS_SLACK));
  const movements = cashMovements(anchored, civilDate('0001-01-01'), movementsLimit, holidaysByYear);

  const endBalance = (accountId: string, k: number): number => {
    const r = accountBalance(anchored, accountId, endOf[k] as CivilDate, movements);
    return r.ok ? r.value : 0;
  };

  // Movements classified by month (from today's month); those up to the account's anchor are only shown, as settled.
  const inCash = new Set(cashAccounts.map((c) => c.id));
  const monthIndex = new Map(referenceMonths.map((c, k) => [c, k] as const));
  const byMonth = referenceMonths.map(emptyMonth);
  const settledByMonth = referenceMonths.map(emptyMonth);
  const obligationsByMonth = referenceMonths.map(() => 0); // statements and account installments leaving in each month
  let obligationsBeyondHorizon = 0;
  for (const m of movements) {
    const anchor = accountAnchor.get(m.accountId);
    if (anchor === undefined || anchor === null) continue;
    const k = monthIndex.get(referenceMonthOf(m.date));
    if (m.date <= anchor) {
      if (k !== undefined && inCash.has(m.accountId)) classify(m, settledByMonth[k] as MonthMovements);
      continue;
    }
    const isObligation = m.category === 'statement' || m.category === 'account_installment';
    if (isObligation && k !== undefined) obligationsByMonth[k] = (obligationsByMonth[k] as number) + m.amount;
    if (isObligation && k === undefined && m.date > (endOf[horizon - 1] as CivilDate)) obligationsBeyondHorizon += m.amount;
    if (k !== undefined && inCash.has(m.accountId)) classify(m, byMonth[k] as MonthMovements);
  }
  // A statement due before the balance and never confirmed as paid still leaves the cash this month.
  const overdue = overdueStatements(anchored, today, holidaysByYear).reduce((t, f) => t + f.owed, 0);
  (byMonth[0] as MonthMovements).statements += overdue;
  (settledByMonth[0] as MonthMovements).statements -= overdue;
  // obligationsAfter[k] = Σ (negative) of statement/installment movements dated after the end of month k.
  const obligationsAfter = referenceMonths.map(() => 0);
  let accumulated = obligationsBeyondHorizon;
  for (let k = horizon - 1; k >= 0; k--) {
    obligationsAfter[k] = accumulated;
    accumulated += obligationsByMonth[k] as number;
  }

  const payments = billPayments(s);
  const receipts = incomeReceipts(s);
  const monthFlow = (k: number): MonthFlow => {
    const comp = referenceMonths[k] as ReferenceMonth;
    const holidays = holidaysOfYearAndNext(holidaysByYear, comp);
    let projectedIncomes = 0;
    let settledInflows = 0;
    let divergentIncome = false;
    for (const r of s.incomes) {
      const dm = monthIncome(r, comp, receipts);
      if (dm === null) continue;
      if (dm.divergence !== null) divergentIncome = true;
      if (dm.source === 'received') continue; // already in the movements
      if (dm.date > baseDate) projectedIncomes += dm.amount;
      else settledInflows += dm.amount;
    }
    let receivables = 0;
    for (const i of monthReceivables(s.receivables, comp)) {
      if (i.date > baseDate) receivables += i.amount;
      else settledInflows += i.amount;
    }
    let bills = 0;
    for (const c of s.bills) {
      const o = billOccurrence(c, comp, payments, holidays);
      if (o !== null && !o.paid) bills += o.amount;
    }
    const days = k === 0 ? remainingDaysInMonth(today) : daysInMonth(comp);
    return { projectedIncomes, divergentIncome, receivables, bills, spending: p.dailySpending * days, settledInflows };
  };

  const debts = debtStates(s, today);
  const realPayments = realDebtPayments(s, today);
  const debtsInitialBalance = debts.reduce((t, d) => t + d.initialBalance, 0);

  /** Interest → real future payment → remaining planned payment, per debt. The surplus allocation comes after. */
  const advanceDebtsToPlanned = (comp: ReferenceMonth): { interest: number; planned: number; start: number[] } => {
    let interest = 0;
    let planned = 0;
    const start: number[] = [];
    for (const d of debts) {
      start.push(d.balance);
      const yields = d.balance > SIMULATED_MAX_BALANCE ? { balance: d.balance, interest: 0 } : applyMonthInterest(cents(d.balance), d.rate);
      const real = realPayments.get(`${d.id}|${comp}`) ?? { month: 0, future: 0 };
      const afterReal = yields.balance - Math.min(real.future, yields.balance);
      const plannedDue = Math.min(Math.max(0, d.planned - real.month), afterReal);
      d.balance = afterReal - plannedDue;
      interest += yields.interest;
      planned += plannedDue;
    }
    return { interest, planned, start };
  };

  const steps: Step[] = [];
  let accumulatedFlow = -overdue; // not in the balances: its due date is before them
  let exitMonth: ReferenceMonth | null = null;
  for (let k = 0; k < horizon; k++) {
    const comp = referenceMonths[k] as ReferenceMonth;
    const f = monthFlow(k);
    const month = byMonth[k] as MonthMovements;
    const settled = settledByMonth[k] as MonthMovements;
    const d = advanceDebtsToPlanned(comp);

    const inflows = month.inflows + f.projectedIncomes + f.receivables;
    const outflows = f.bills + month.statements + month.debts + d.planned + month.other + f.spending;
    const surplus = inflows - outflows;
    // Only the projected flow enters the accumulation: the movements are already in the balances (anchor + transactions).
    accumulatedFlow += f.projectedIncomes + f.receivables - f.bills - f.spending - d.planned;

    const cashAccountBalances = cashAccounts.reduce((t, c) => t + endBalance(c.id, k), 0);
    const cashBeforeAllocation = cashAccountBalances + accumulatedFlow;
    const debtsTotal = debts.reduce((t, x) => t + x.balance, 0);
    const available = Math.min(surplus, cashBeforeAllocation, debtsTotal);
    const allocations = available > 0 && p.surplusStrategy !== 'keep'
      ? allocateSurplus(cents(available), debts.map((x) => ({ id: x.id, balance: cents(x.balance), rate: x.rate, priority: x.priority })), p.surplusStrategy)
      : [];
    let allocated = 0;
    for (const a of allocations) {
      const target = debts.find((x) => x.id === a.id);
      if (target) target.balance -= a.amount;
      allocated += a.amount;
    }
    accumulatedFlow -= allocated;

    const debtsBalance = debts.reduce((t, x) => t + x.balance, 0);
    const cash = cashAccountBalances + accumulatedFlow;
    const position =
      positionAccounts.reduce((t, c) => t + endBalance(c.id, k), 0) + accumulatedFlow + (obligationsAfter[k] as number) - debtsBalance;

    const alerts: Alert[] = [];
    if (cash < 0) alerts.push('negative_cash');
    if (debts.some((x, i) => x.balance > (d.start[i] as number))) alerts.push('grows_debt');
    if (f.divergentIncome) alerts.push('divergent_income');
    if (exitMonth === null && position >= 0) exitMonth = comp;

    steps.push({
      referenceMonth: comp,
      monthEndCash: cents(cash),
      monthEndPosition: cents(position),
      inflows: cents(inflows),
      bills: cents(f.bills),
      paidStatements: cents(month.statements),
      debtPayments: cents(month.debts + d.planned + allocated),
      debtInterest: cents(d.interest),
      totalDailySpending: cents(f.spending),
      otherOutflows: cents(month.other),
      settledInflows: cents(settled.inflows + f.settledInflows),
      settledOutflows: cents(settled.statements + settled.other),
      surplus: cents(surplus),
      alerts,
    });
  }

  if (exitMonth !== null) return { type: 'complete', steps, exitMonth };
  const debtsFinalBalance = debts.reduce((t, x) => t + x.balance, 0);
  const noExitReason = debtsFinalBalance > debtsInitialBalance ? 'grows_debt' : 'horizonte';
  return { type: 'complete', steps, exitMonth, noExitReason };
}

interface MonthMovements {
  inflows: number;
  statements: number;
  debts: number;
  other: number;
}

function emptyMonth(): MonthMovements {
  return { inflows: 0, statements: 0, debts: 0, other: 0 };
}

function classify(m: Movement, month: MonthMovements): void {
  switch (m.category) {
    case 'statement':
      month.statements -= m.amount;
      return;
    case 'debt_payment':
      month.debts -= m.amount;
      return;
    case 'account_installment':
      month.other -= m.amount;
      return;
    case 'other':
      if (m.amount >= 0) month.inflows += m.amount;
      else month.other -= m.amount;
  }
}
