import { getSpending } from '@/server/use-cases/spending/get-spending';
import type { Spending, SpendingItem } from '@/server/use-cases/spending/get-spending';
import { categoryCeilings } from '../../../../packages/core/test/reference/brief-snapshot';
import { TODAY, nowSnapshot, reais } from './now-snapshot';

export { TODAY, reais };

/** The approved screen (docs/redesign/screens/03-spending.png), with the brother's debt recorded. */
export const spendingView: Spending = getSpending(
  { ...nowSnapshot, receivables: [{ id: 'debt', transactionId: 'brother', amount: reais(240), combinedDate: null, paidOffAt: null }] },
  [...categoryCeilings].map(([category, amount]) => ({ category, amount })), TODAY,
);

export function itemOf(id: string, view: Spending = spendingView): SpendingItem {
  const item = view.transactions.find((t) => t.id === id);
  if (!item) throw new Error(`No item ${id}`);
  return item;
}

export const reply = (status: number, body: unknown = {}): Response => new Response(JSON.stringify(body), { status });
