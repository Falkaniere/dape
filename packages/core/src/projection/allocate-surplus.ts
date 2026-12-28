import { cents } from '../types/brands';
import type { Cents, Ppm } from '../types/brands';

export type SurplusStrategy = 'avalanche' | 'manual_order';

export interface DebtForSurplus {
  id: string;
  balance: Cents;
  rate: Ppm;
  priority: number;
}

function byId(a: DebtForSurplus, b: DebtForSurplus): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Distributes the month's surplus among the debts, never beyond each one's balance.
 * - avalanche: highest rate first; ties broken by lowest priority, then by id;
 * - manual_order: by priority (lowest first), then by id.
 * Returns only the allocations > 0.
 */
export function allocateSurplus(
  surplus: Cents,
  debts: readonly DebtForSurplus[],
  strategy: SurplusStrategy,
): { id: string; amount: Cents }[] {
  const sorted = debts
    .filter((d) => d.balance > 0)
    .sort((a, b) =>
      strategy === 'avalanche'
        ? b.rate - a.rate || a.priority - b.priority || byId(a, b)
        : a.priority - b.priority || byId(a, b),
    );
  let remaining: number = surplus;
  const allocations: { id: string; amount: Cents }[] = [];
  for (const d of sorted) {
    if (remaining <= 0) break;
    const amount = Math.min(remaining, d.balance);
    allocations.push({ id: d.id, amount: cents(amount) });
    remaining -= amount;
  }
  return allocations;
}
