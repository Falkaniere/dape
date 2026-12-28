import { referenceMonthOf } from '../calendar/dates';
import type { Snapshot, TransactionSnapshot } from '../projection/snapshot';
import { cents } from '../types/brands';
import type { ReferenceMonth } from '../types/brands';
import type { StatementLine } from './statement-lines';

export type AccountSpendingLine = Pick<StatementLine, 'transactionId' | 'amount' | 'kind' | 'category' | 'counterpart'>;

/** Pix, debit and cash. Bills and installment plans are fixed outflows, shown with the bills. */
function isAccountPurchase(t: TransactionSnapshot | undefined): t is TransactionSnapshot {
  return t !== undefined && t.type === 'expense' && t.accountId !== null && t.billId === null && t.nInstallments === 1;
}

/** Purchases of the calendar month that did not go through a card, and what came back of them. */
export function accountSpendingLines(s: Snapshot, month: ReferenceMonth): AccountSpendingLine[] {
  const byId = new Map(s.transactions.map((t) => [t.id, t]));
  return s.transactions.filter((t) => referenceMonthOf(t.date) === month).flatMap((t): AccountSpendingLine[] => {
    const isRefund = t.type === 'reversal';
    const purchase = isRefund ? byId.get(t.reversedId ?? '') : t;
    if (!isAccountPurchase(purchase)) return [];
    return [{
      transactionId: t.id, amount: cents(isRefund ? -t.totalAmount : t.totalAmount), kind: purchase.counterpart === null ? 'spending' : 'third_party',
      category: purchase.category, counterpart: purchase.counterpart,
    }];
  });
}
