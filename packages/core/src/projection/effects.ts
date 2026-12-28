import { statementDates } from '../calendar/purchase-statement';
import { statementDepartures } from '../statement/statement-departures';
import { statementLines } from '../statement/statement-lines';
import type { StatementLine } from '../statement/statement-lines';
import { add, cents } from '../types/brands';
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
 *   for that statement, made after the closing: then the real payment counts (category `statement`). A payment made
 *   while the statement is open is an advance: only the rest leaves on the due date.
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
  lines: StatementLine[];
}

function key(cardId: string, referenceMonth: ReferenceMonth): string {
  return `${cardId}|${referenceMonth}`;
}

/** Charges per statement (card × due-date reference month), with the known or default dates. */
export function calculatedStatements(s: Snapshot, holidaysByYear: HolidaysByYear): CalculatedStatement[] {
  const cards = new Map(s.cards.map((c) => [c.id, c]));
  const totals = new Map<string, { cardId: string; referenceMonth: ReferenceMonth; lines: StatementLine[] }>();
  for (const line of statementLines(s, holidaysByYear)) {
    const { cardId, referenceMonth } = line;
    const k = key(cardId, referenceMonth);
    const current = totals.get(k) ?? { cardId, referenceMonth, lines: [] };
    current.lines.push(line);
    totals.set(k, current);
  }

  const result: CalculatedStatement[] = [];
  for (const { cardId, referenceMonth, lines } of totals.values()) {
    const card = cards.get(cardId);
    if (!card) continue;
    const known = s.statements.filter((f) => f.cardId === cardId);
    result.push({ cardId, referenceMonth, ...statementDates(referenceMonth, card, known, holidaysByYear), total: add(...lines.map((l) => l.amount)), lines });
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

/** What the transactions moved in the accounts. A card statement only moves them once its payment is recorded. */
export function recordedMovements(s: Snapshot): Movement[] {
  const byId = new Map(s.transactions.map((l) => [l.id, l]));
  return s.transactions.flatMap((l) => transactionMovements(l, s, byId));
}

/** All account movements (of any account) with `from ≤ date ≤ until`, sorted by date, with each unpaid statement leaving on its due date. */
export function cashMovements(
  s: Snapshot,
  de: CivilDate,
  until: CivilDate,
  holidaysByYear: HolidaysByYear,
): Movement[] {
  const all = recordedMovements(s);
  const departure = statementDepartures(s, holidaysByYear);
  const cardAccount = new Map(s.cards.map((c) => [c.id, c.paymentAccountId]));
  for (const f of calculatedStatements(s, holidaysByYear)) {
    const accountId = cardAccount.get(f.cardId);
    const leaves = departure(f.cardId, f.referenceMonth);
    if (accountId === undefined || leaves === null || leaves.paid !== null) continue;
    // An advance larger than the statement is not money coming back: the bank keeps it as credit.
    const owed = leaves.advance > 0 ? Math.max(0, f.total - leaves.advance) : f.total;
    if (owed !== 0) all.push({ date: leaves.date, accountId, amount: cents(-owed), category: 'statement' });
  }

  return all
    .filter((m) => m.date >= de && m.date <= until)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : a.amount - b.amount));
}
