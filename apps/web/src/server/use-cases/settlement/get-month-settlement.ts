import { billOccurrence, billPayments, incomeReceipts, monthIncome, nationalBankHolidays, referenceMonthOf, unpaidStatements } from '@dape/core';
import type { Cents, CivilDate, ReferenceMonth, Snapshot } from '@dape/core';

/** A bill, card statement or income of the month that the reported balance may already have. */
export interface SettlementItem {
  id: string;
  type: 'bill' | 'statement' | 'income';
  description: string;
  amount: Cents;
  /** The day it is due or expected. */
  date: CivilDate;
  /** The day to record it on: never after the balance, so recording it does not change the balance. */
  settledOn: CivilDate;
  /** Account to record it on. */
  accountId: string;
}

export interface MonthSettlement {
  balanceDate: CivilDate;
  /** Something was due or expected up to the day of the balance: the projection counts it as still to come until the user answers. */
  needsAnswer: boolean;
  /** Cash accounts to update first: with balances of different days, the same answer is right for one and wrong for another. */
  outdatedBalances: { id: string; name: string }[];
  items: SettlementItem[];
}

interface CashAnchor {
  accountId: string;
  name: string;
  date: CivilDate;
}

/** Latest reported balance of each cash account; null while one of them has none (there is no Map yet either). */
function cashAnchors(s: Snapshot, today: CivilDate): CashAnchor[] | null {
  const anchors: CashAnchor[] = [];
  for (const account of s.accounts.filter((a) => a.inCash)) {
    const dates = s.reportedBalances.filter((b) => b.accountId === account.id && b.date <= today).map((b) => b.date);
    if (dates.length === 0) return null;
    anchors.push({ accountId: account.id, name: account.name, date: dates.reduce((a, b) => (a > b ? a : b)) });
  }
  return anchors;
}

function earlier(a: CivilDate, b: CivilDate): CivilDate {
  return a < b ? a : b;
}

function pendingBills(s: Snapshot, month: ReferenceMonth, { date: balanceDate, accountId }: CashAnchor): SettlementItem[] {
  const year = Number(month.slice(0, 4));
  const holidays = new Set([...nationalBankHolidays(year), ...nationalBankHolidays(year + 1)]);
  const payments = billPayments(s);
  return s.bills.flatMap((b) => {
    const o = billOccurrence(b, month, payments, holidays);
    if (o === null || o.paid) return [];
    return [{ id: b.id, type: 'bill' as const, description: b.description, amount: o.amount, date: o.due, settledOn: earlier(o.due, balanceDate), accountId }];
  });
}

/** Closed statements due in the month and not paid. One still open on the day of the balance could not have been settled by then. */
function pendingStatements(s: Snapshot, month: ReferenceMonth, balanceDate: CivilDate): SettlementItem[] {
  return unpaidStatements(s, nationalBankHolidays).flatMap((f) => {
    const settledOn = earlier(f.dueAt, balanceDate);
    if (f.statementId === null || referenceMonthOf(f.dueAt) !== month || settledOn <= f.closesAt) return [];
    const card = s.cards.find((c) => c.id === f.cardId)?.name ?? '';
    return [{ id: f.statementId, type: 'statement' as const, description: `Fatura ${card}`.trim(), amount: f.owed, date: f.dueAt, settledOn, accountId: f.accountId }];
  });
}

/** Only the incomes the projection still adds: one expected up to the oldest balance is already taken as received. */
function expectedIncomes(s: Snapshot, month: ReferenceMonth, { date: balanceDate, accountId }: CashAnchor, oldestBalance: CivilDate): SettlementItem[] {
  const receipts = incomeReceipts(s);
  return s.incomes.flatMap((r) => {
    const income = monthIncome(r, month, receipts);
    if (income === null || income.source === 'received' || income.amount === 0 || income.date <= oldestBalance) return [];
    return [{ id: r.id, type: 'income' as const, description: 'Renda', amount: income.amount, date: income.date, settledOn: earlier(income.date, balanceDate), accountId }];
  });
}

/**
 * What to ask about the current month: the unpaid bills and statements and the expected incomes that the reported balance may already have.
 * Null when there is nothing to ask, or when the balance is from another month (it cannot have this month's bills).
 * With balances of different days there is no question: recording a bill in the wrong account would inflate the cash,
 * so the balances of today are asked for first.
 */
export function getMonthSettlement(s: Snapshot, today: CivilDate): MonthSettlement | null {
  const anchors = cashAnchors(s, today);
  if (anchors === null || anchors.length === 0) return null;
  const month = referenceMonthOf(today);
  const latest = anchors.reduce((a, b) => (b.date > a.date ? b : a));
  if (referenceMonthOf(latest.date) !== month) return null;
  const oldestBalance = anchors.map((a) => a.date).reduce(earlier);

  const outflows = [...pendingBills(s, month, latest), ...pendingStatements(s, month, latest.date)].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const items = [...outflows, ...expectedIncomes(s, month, latest, oldestBalance)];
  if (items.length === 0) return null;
  const sameDay = oldestBalance === latest.date;
  return {
    balanceDate: latest.date, needsAnswer: items.some((i) => i.date <= latest.date),
    outdatedBalances: sameDay ? [] : anchors.filter((a) => a.date < today).map((a) => ({ id: a.accountId, name: a.name })),
    items: sameDay ? items : [],
  };
}
