import { cashMovements, accountBalance, civilDate, debtBalance, formatBrl, nationalBankHolidays } from '@dape/core';
import type { Bill, Cents, CivilDate, Income, Snapshot } from '@dape/core';
import { getAccountsPayable } from '../get-accounts-payable';
import { getMonthSettlement } from '../settlement/get-month-settlement';
import type { MonthSettlement } from '../settlement/get-month-settlement';
import type { FirstRunStep } from './steps';

export type RemovalTarget = 'income' | 'bill' | 'debt' | 'transaction';

/** Something the user already told the app, ready to show and to remove. */
export interface RecordedItem {
  id: string;
  label: string;
  detail: string;
  removal: RemovalTarget;
}
export interface FirstRunAccount {
  id: string;
  name: string;
  balance: Cents | null;
}

export interface FirstRun {
  accounts: FirstRunAccount[];
  incomes: RecordedItem[];
  debts: RecordedItem[];
  bills: RecordedItem[];
  settlement: MonthSettlement | null;
  initialStep: FirstRunStep;
}

/** Without an account nothing can be projected: the Map would show an exit month computed from nothing. */
export function needsFirstRun(s: Snapshot): boolean {
  return s.accounts.length === 0;
}

function describeIncome(r: Income): RecordedItem {
  const base = { id: r.id, removal: 'income' as const };
  if (r.type === 'variable') return { ...base, label: 'Renda que varia', detail: `no mínimo ${formatBrl(r.floor ?? (0 as Cents))} por mês` };
  const amount = formatBrl(r.amount ?? (0 as Cents));
  if (r.type === 'one_off') return { ...base, label: 'Renda única', detail: amount };
  return { ...base, label: 'Renda fixa', detail: `${amount} todo dia ${r.day}` };
}

function describeBill(c: Bill): RecordedItem {
  const when = { monthly: `todo dia ${c.dueDay}`, yearly: `todo ano, dia ${c.dueDay}/${c.dueMonth}`, once: `uma vez, dia ${c.dueDay}` }[c.recurrence];
  return { id: c.id, label: c.description, detail: `${formatBrl(c.amount)} ${when}`, removal: 'bill' };
}

function growingDebts(s: Snapshot, today: CivilDate): RecordedItem[] {
  return s.debts
    .filter((d) => d.paidOffAt === null || d.paidOffAt > today)
    .map((d) => {
      const balance = debtBalance(s, d.id, today);
      return { id: d.id, label: d.description, detail: balance.ok ? `${formatBrl(balance.value)} hoje, com juros` : 'Sem saldo informado', removal: 'debt' };
    });
}

function installmentPlans(s: Snapshot, today: CivilDate): RecordedItem[] {
  const onAccount = new Set(s.transactions.filter((l) => l.accountId !== null).map((l) => l.id));
  const plans = getAccountsPayable(s, today).installments.items.filter((i) => onAccount.has(i.transactionId)).map((i): RecordedItem => ({
    id: i.transactionId, label: i.description, detail: `${i.remaining} de ${formatBrl(i.installmentAmount)}`, removal: 'transaction',
  }));
  const lastInstallments = s.transactions
    .filter((l) => l.type === 'expense' && l.accountId !== null && l.nInstallments === 1 && l.date > today)
    .map((l): RecordedItem => ({ id: l.id, label: l.description, detail: `1 de ${formatBrl(l.totalAmount)}`, removal: 'transaction' }));
  return [...plans, ...lastInstallments];
}

function firstEmptyStep(f: Omit<FirstRun, 'initialStep'>): FirstRunStep {
  if (f.incomes.length === 0) return 'incomes';
  if (f.bills.length > 0) return 'savings';
  return f.debts.length > 0 ? 'bills' : 'debts';
}

/** What each guided step already has, and where to resume. Every number comes from the core. */
export function getFirstRun(s: Snapshot, today: CivilDate): FirstRun {
  const movements = cashMovements(s, civilDate('0001-01-01'), today, nationalBankHolidays);
  const data = {
    accounts: s.accounts.map((c): FirstRunAccount => {
      const balance = accountBalance(s, c.id, today, movements);
      return { id: c.id, name: c.name, balance: balance.ok ? balance.value : null };
    }),
    incomes: s.incomes.map(describeIncome),
    debts: [...installmentPlans(s, today), ...growingDebts(s, today)],
    bills: s.bills.map(describeBill),
    settlement: getMonthSettlement(s, today),
  };
  return { ...data, initialStep: firstEmptyStep(data) };
}
