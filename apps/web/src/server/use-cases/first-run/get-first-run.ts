import { accountToday, debtBalance, formatBrl, installmentPlans } from '@dape/core';
import type { Bill, Cents, CivilDate, Income, Snapshot } from '@dape/core';
import { getMonthSettlement } from '../settlement/get-month-settlement';
import type { MonthSettlement } from '../settlement/get-month-settlement';
import { joined } from '@/components/joined';
import type { FirstRunStep } from './steps';

export type RemovalTarget = 'income' | 'card' | 'bill' | 'debt' | 'transaction';

/** Something the user already told the app, ready to show and to remove. */
export interface RecordedItem {
  id: string;
  label: string;
  detail: string;
  /** Null when it cannot be removed here. */
  removal: RemovalTarget | null;
}
export interface FirstRunAccount {
  id: string;
  name: string;
  balance: Cents | null;
  /** Part of the daily balance: only these can pay a card without hiding the ceiling. */
  inCash: boolean;
}

export interface FirstRun {
  accounts: FirstRunAccount[];
  incomes: RecordedItem[];
  cards: RecordedItem[];
  debts: RecordedItem[];
  bills: RecordedItem[];
  settlement: MonthSettlement | null;
  initialStep: FirstRunStep;
}

export interface FirstRunOptions {
  /** The user said they use no credit card. */
  noCard?: boolean;
  /** A step opened directly, from another screen. */
  asked?: FirstRunStep;
}

/** Without an account nothing can be projected: the screens would show numbers computed from nothing. */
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

/** Removing a card with purchases would hide from Gastos what is still owed. */
function describeCard(s: Snapshot, c: Snapshot['cards'][number]): RecordedItem {
  const dates = `Fecha dia ${c.closingDay}, vence dia ${c.dueDay}`;
  const used = s.transactions.some((t) => t.cardId === c.id);
  return { id: c.id, label: c.name, detail: used ? `${dates}. Já tem compras, por isso não sai daqui. Os dias se corrigem em Contas.` : dates, removal: used ? null : 'card' };
}

function describeBill(c: Bill): RecordedItem {
  const when = { monthly: `todo dia ${c.dueDay}`, yearly: `todo ano, dia ${c.dueDay}/${c.dueMonth}`, once: `uma vez, dia ${c.dueDay}` }[c.recurrence];
  return { id: c.id, label: c.description, detail: `${formatBrl(c.amount)} ${when}`, removal: 'bill' };
}

const activeDebts = (s: Snapshot, today: CivilDate) => s.debts.filter((d) => d.paidOffAt === null || d.paidOffAt > today);

/** Without any of these the projection stops (see `project`). */
function missingOfDebt(s: Snapshot, d: Snapshot['debts'][number], today: CivilDate): string[] {
  return [
    ...(debtBalance(s, d.id, today).ok ? [] : ['saldo']),
    ...(d.rate === null ? ['juros'] : []),
    ...(d.plannedPayment === null ? ['pagamento por mês'] : []),
  ];
}

function growingDebts(s: Snapshot, today: CivilDate): RecordedItem[] {
  return activeDebts(s, today).map((d) => {
    const balance = debtBalance(s, d.id, today);
    const missing = missingOfDebt(s, d, today);
    const detail = missing.length > 0 || !balance.ok ? `Falta informar: ${joined(missing)}. Remova e salve de novo.` : `${formatBrl(balance.value)} hoje, com juros`;
    return { id: d.id, label: d.description, detail, removal: 'debt' };
  });
}

function bookletInstallments(s: Snapshot, today: CivilDate): RecordedItem[] {
  const plans = installmentPlans(s, today).plans.filter((i) => i.cardId === null).map((i): RecordedItem => ({
    id: i.transactionId, label: i.description, detail: `${i.remaining} de ${formatBrl(i.amount)}`, removal: 'transaction',
  }));
  const lastInstallments = s.transactions
    .filter((l) => l.type === 'expense' && l.accountId !== null && l.nInstallments === 1 && l.date > today)
    .map((l): RecordedItem => ({ id: l.id, label: l.description, detail: `1 de ${formatBrl(l.totalAmount)}`, removal: 'transaction' }));
  return [...plans, ...lastInstallments];
}

function firstMissingStep(f: Omit<FirstRun, 'initialStep'>, noCard: boolean, debtsComplete: boolean): FirstRunStep {
  if (f.incomes.length === 0) return 'incomes';
  if (f.cards.length === 0 && !noCard) return 'card';
  return f.bills.length > 0 && debtsComplete ? 'savings' : 'bills';
}

/** What each guided step already has, and where to resume. Every number comes from the core. */
export function getFirstRun(s: Snapshot, today: CivilDate, { noCard = false, asked }: FirstRunOptions = {}): FirstRun {
  const data = {
    accounts: s.accounts.map((c): FirstRunAccount => ({ id: c.id, name: c.name, balance: accountToday(s, c.id, today), inCash: c.inCash })),
    incomes: s.incomes.map(describeIncome),
    cards: s.cards.filter((c) => !c.archived).map((c) => describeCard(s, c)),
    debts: [...bookletInstallments(s, today), ...growingDebts(s, today)],
    bills: s.bills.map(describeBill),
    settlement: getMonthSettlement(s, today),
  };
  const debtsComplete = activeDebts(s, today).every((d) => missingOfDebt(s, d, today).length === 0);
  // Every other step needs an account, which comes with the first one.
  const initialStep = asked !== undefined && !needsFirstRun(s) ? asked : firstMissingStep(data, noCard, debtsComplete);
  return { ...data, initialStep };
}

/** Where the statement sent from the card step leads: to what is still missing, or to the answer. */
export function afterStatement({ initialStep, accounts }: FirstRun): 'steps' | 'now' {
  return initialStep === 'savings' && accounts.every((a) => a.balance !== null) ? 'now' : 'steps';
}
