import { cents } from '../types/brands';
import type { Cents, Ppm } from '../types/brands';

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
 * - avalanche: maior taxa primeiro; empate pela menor prioridade, depois pelo id;
 * - ordem_manual: pela prioridade (menor primeiro), depois pelo id.
 * Returns only the allocations > 0.
 */
export function allocateSurplus(
  surplus: Cents,
  debts: readonly DebtForSurplus[],
  strategy: 'avalanche' | 'manual_order',
): { id: string; value: Cents }[] {
  const sorted = debts
    .filter((d) => d.balance > 0)
    .sort((a, b) =>
      strategy === 'avalanche'
        ? b.rate - a.rate || a.priority - b.priority || byId(a, b)
        : a.priority - b.priority || byId(a, b),
    );
  let remaining: number = surplus;
  const allocations: { id: string; value: Cents }[] = [];
  for (const d of sorted) {
    if (remaining <= 0) break;
    const value = Math.min(remaining, d.balance);
    allocations.push({ id: d.id, value: cents(value) });
    remaining -= value;
  }
  return allocations;
}
