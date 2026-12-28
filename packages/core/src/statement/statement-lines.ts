import { purchaseStatement } from '../calendar/purchase-statement';
import type { HolidaysByYear, Snapshot, TransactionSnapshot } from '../projection/snapshot';
import { cents } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';

/** `spending`: the user's purchases in full. `installment`: one installment. `third_party`: someone else's purchase, in full or not. */
export type StatementLineKind = 'spending' | 'installment' | 'third_party';

/** One charge of a card statement. `transactionId` is the reversal's own id when the line is a credit (negative amount). */
export interface StatementLine {
  transactionId: string;
  cardId: string;
  referenceMonth: ReferenceMonth;
  amount: Cents;
  kind: StatementLineKind;
  category: string | null;
  counterpart: string | null;
}

function kindOf(purchase: TransactionSnapshot): StatementLineKind {
  if (purchase.counterpart !== null) return 'third_party';
  return purchase.nInstallments > 1 ? 'installment' : 'spending';
}

/** Every charge and credit of every card statement. The totals of the statements are the sum of these lines. */
export function statementLines(s: Snapshot, holidaysByYear: HolidaysByYear): StatementLine[] {
  const cards = new Map(s.cards.map((c) => [c.id, c]));
  const purchases = new Map(s.transactions.filter((t) => t.type === 'expense' && t.cardId !== null).map((t) => [t.id, t]));
  const installments = new Map<string, Snapshot['installments']>();
  for (const i of s.installments) installments.set(i.transactionId, [...(installments.get(i.transactionId) ?? []), i]);

  const monthOf = (cardId: string, date: CivilDate): ReferenceMonth | null => {
    const card = cards.get(cardId);
    return card ? purchaseStatement(date, card, s.statements.filter((f) => f.cardId === cardId), holidaysByYear).referenceMonth : null;
  };
  const line = (transactionId: string, purchase: TransactionSnapshot, month: ReferenceMonth | null, amount: number): StatementLine[] =>
    month === null || purchase.cardId === null ? [] : [{
      transactionId, cardId: purchase.cardId, referenceMonth: month, amount: cents(amount),
      kind: kindOf(purchase), category: purchase.category, counterpart: purchase.counterpart,
    }];

  return s.transactions.flatMap((t) => {
    if (purchases.has(t.id)) {
      const stored = installments.get(t.id);
      return stored ? stored.flatMap((i) => line(t.id, t, i.referenceMonth, i.amount)) : line(t.id, t, monthOf(t.cardId as string, t.date), t.totalAmount);
    }
    const original = t.type === 'reversal' && t.reversedId !== null ? purchases.get(t.reversedId) : undefined;
    return original ? line(t.id, original, monthOf(original.cardId as string, t.date), -t.totalAmount) : [];
  });
}
