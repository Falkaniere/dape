import { civilDate, comparePurchase } from '@dape/core';
import type { PurchaseIdea, Snapshot } from '@dape/core';
import type { PurchaseSimulation } from '@/components/chat/purchase-wording';
import { TODAY, briefEstimates, briefSnapshot, reais } from '../../../../packages/core/test/reference/brief-snapshot';

/** The TV of the brief: R$ 1.800, in 10x or in full in September. */
export function tvSimulation(idea: Partial<PurchaseIdea> = {}, over: Partial<Omit<PurchaseSimulation, 'comparison'>> = {}, snapshot: Snapshot = briefSnapshot): PurchaseSimulation {
  const purchase: PurchaseIdea = { amount: reais(1800), nInstallments: 10, rate: null, paymentMethod: { cardId: 'card' }, laterDate: civilDate('2027-09-10'), ...idea };
  const comparison = comparePurchase(snapshot, TODAY, briefEstimates, purchase);
  if (comparison.type !== 'complete') throw new Error(comparison.type);
  return { comparison, amount: purchase.amount, paidWith: 'card', said: { nInstallments: 10 }, rate: purchase.rate, estimate: { hasPace: true, cardsWithoutPace: [], cardsOutsideBalance: [] }, ...over };
}

/** The same month with another balance in the checking account. */
export const withBalance = (amount: number): Snapshot => ({
  ...briefSnapshot, reportedBalances: briefSnapshot.reportedBalances.map((b) => (b.accountId === 'cc' ? { ...b, amount: reais(amount) } : b)),
});
