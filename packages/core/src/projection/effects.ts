import { adjustForBusinessDay } from '../calendar/business-day';
import { statementDefaultDates, purchaseStatement } from '../calendar/purchase-statement';
import type { KnownStatement } from '../calendar/purchase-statement';
import { cents } from '../types/brands';
import type { Cents, ReferenceMonth, CivilDate } from '../types/brands';
import type { HolidaysByYear, TransactionSnapshot, Snapshot } from './snapshot';

/**
 * EFFECTS OF TRANSACTIONS ON CASH (rules; only current transactions get here)
 *
 * - Expense on an account, paid in full: −totalAmount on the `date` (category `account_installment`: a future one is
 *   an obligation, like the last installment of a loan, and already weighs on the position).
 * - Expense on an account, in installments (bank slip or booklet): −installment on each `dueAt` (category `account_installment`).
 * - Expense on the card: no direct effect. The statement (sum of the reference month's installments, minus reversal
 *   credits) leaves the `paymentAccountId` on the adjusted `dueAt` — UNLESS a `statement_payment` already exists
 *   for that statement: then the real payment counts (category `statement`).
 * - Income: +totalAmount on the `date`.
 * - Transfer: −at the source, +at the destination (same date).
 * - Statement payment: −on the account and settles the statement. It is NOT a new expense.
 * - Debt payment: −on the account (category `debt_payment`); reduces the debt by `debtBalance`.
 * - Reversal: the inverse of the original's effect on the same payment method. Expense on an account → +amount on the reversal date;
 *   expense on the card → credit on the statement the reversal `date` falls in (it may leave the statement negative,
 *   which is treated as a symmetric credit); income → −amount. A reversal without a current original is ignored.
 * - Balance = latest anchor ≤ `until` + movements after the anchor (see `balances.ts`).
 *
 * v1 limitation: reversing an installment purchase on an account does not cancel the future installments (use "undo").
 */

export type MovementCategory = 'statement' | 'debt_payment' | 'account_installment' | 'other';

/** `+` goes into the account, `−` goes out. */
export interface Movement {
  date: CivilDate;
  accountId: string;
  amount: Cents;
  category: MovementCategory;
}

export interface CalculatedStatement {
  cardId: string;
  referenceMonth: ReferenceMonth;
  statementId: string | null;
  closesAt: CivilDate;
  dueAt: CivilDate;
  /** Sum of charges minus credits; may be negative. */
  total: Cents;
}

function key(cardId: string, referenceMonth: ReferenceMonth): string {
  return `${cardId}|${referenceMonth}`;
}

function cardKnownStatements(s: Snapshot, cardId: string): KnownStatement[] {
  return s.statements.filter((f) => f.cardId === cardId);
}

/** Charges per statement (card × due-date reference month), with the known or default dates. */
export function calculatedStatements(s: Snapshot, holidaysByYear: HolidaysByYear): CalculatedStatement[] {
  const cards = new Map(s.cards.map((c) => [c.id, c]));
  const byId = new Map(s.transactions.map((l) => [l.id, l]));
  const totals = new Map<string, { cardId: string; referenceMonth: ReferenceMonth; total: number }>();

  const add = (cardId: string, referenceMonth: ReferenceMonth, amount: number): void => {
    const k = key(cardId, referenceMonth);
    const current = totals.get(k) ?? { cardId, referenceMonth, total: 0 };
    current.total += amount;
    totals.set(k, current);
  };

  const purchaseReferenceMonth = (cardId: string, date: CivilDate): ReferenceMonth | null => {
    const card = cards.get(cardId);
    return card ? purchaseStatement(date, card, cardKnownStatements(s, cardId), holidaysByYear).referenceMonth : null;
  };

  for (const l of s.transactions) {
    if (l.type === 'expense' && l.cardId !== null) {
      const installments = s.installments.filter((p) => p.transactionId === l.id);
      if (installments.length > 0) {
        for (const p of installments) add(l.cardId, p.referenceMonth, p.amount);
      } else {
        const comp = purchaseReferenceMonth(l.cardId, l.date);
        if (comp !== null) add(l.cardId, comp, l.totalAmount);
      }
    } else if (l.type === 'reversal' && l.reversedId !== null) {
      const original = byId.get(l.reversedId);
      if (original?.type === 'expense' && original.cardId !== null) {
        const comp = purchaseReferenceMonth(original.cardId, l.date);
        if (comp !== null) add(original.cardId, comp, -l.totalAmount);
      }
    }
  }

  const result: CalculatedStatement[] = [];
  for (const { cardId, referenceMonth, total } of totals.values()) {
    const card = cards.get(cardId);
    if (!card) continue;
    const knownItem = cardKnownStatements(s, cardId).find((f) => f.referenceMonth === referenceMonth);
    const dates =
      knownItem ?? statementDefaultDates(referenceMonth, card, holidaysByYear(Number(referenceMonth.slice(0, 4))));
    result.push({
      cardId, referenceMonth, statementId: knownItem?.id ?? null,
      closesAt: dates.closesAt, dueAt: dates.dueAt, total: cents(total),
    });
  }
  return result.sort((a, b) => (a.dueAt < b.dueAt ? -1 : a.dueAt > b.dueAt ? 1 : a.cardId < b.cardId ? -1 : 1));
}

function transactionMovements(l: TransactionSnapshot, s: Snapshot, byId: Map<string, TransactionSnapshot>): Movement[] {
  const mov = (accountId: string, date: CivilDate, amount: number, category: MovementCategory = 'other'): Movement => ({
    date, accountId, amount: cents(amount), category,
  });
  switch (l.type) {
    case 'income':
      return l.accountId === null ? [] : [mov(l.accountId, l.date, l.totalAmount)];
    case 'transfer':
      return l.accountId === null || l.destinationAccountId === null
        ? []
        : [mov(l.accountId, l.date, -l.totalAmount), mov(l.destinationAccountId, l.date, l.totalAmount)];
    case 'statement_payment':
      return l.accountId === null ? [] : [mov(l.accountId, l.date, -l.totalAmount, 'statement')];
    case 'debt_payment':
      return l.accountId === null ? [] : [mov(l.accountId, l.date, -l.totalAmount, 'debt_payment')];
    case 'expense': {
      if (l.accountId === null) return []; // card: effect via the statement
      const installments = s.installments.filter((p) => p.transactionId === l.id);
      if (installments.length <= 1 && l.nInstallments <= 1) return [mov(l.accountId, l.date, -l.totalAmount, 'account_installment')];
      return installments.map((p) => mov(l.accountId as string, p.dueAt ?? l.date, -p.amount, 'account_installment'));
    }
    case 'reversal': {
      const original = l.reversedId === null ? undefined : byId.get(l.reversedId);
      if (original?.accountId == null) return [];
      if (original.type === 'expense') return [mov(original.accountId, l.date, l.totalAmount)];
      if (original.type === 'income') return [mov(original.accountId, l.date, -l.totalAmount)];
      return [];
    }
  }
}

/** All account movements (of any account) with `from ≤ date ≤ until`, sorted by date. */
export function cashMovements(
  s: Snapshot,
  de: CivilDate,
  until: CivilDate,
  holidaysByYear: HolidaysByYear,
): Movement[] {
  const byId = new Map(s.transactions.map((l) => [l.id, l]));
  const all: Movement[] = s.transactions.flatMap((l) => transactionMovements(l, s, byId));

  const paidStatements = new Set<string>();
  for (const l of s.transactions) {
    const f = l.type === 'statement_payment' && l.statementId !== null ? s.statements.find((x) => x.id === l.statementId) : undefined;
    if (f) paidStatements.add(key(f.cardId, f.referenceMonth));
  }
  const cardAccount = new Map(s.cards.map((c) => [c.id, c.paymentAccountId]));
  for (const f of calculatedStatements(s, holidaysByYear)) {
    const accountId = cardAccount.get(f.cardId);
    if (accountId === undefined || f.total === 0 || paidStatements.has(key(f.cardId, f.referenceMonth))) continue;
    all.push({ date: adjustForBusinessDay(f.dueAt, holidaysByYear(Number(f.dueAt.slice(0, 4)))), accountId, amount: cents(-f.total), category: 'statement' });
  }

  return all
    .filter((m) => m.date >= de && m.date <= until)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : a.amount - b.amount));
}
