import { add, cents } from '../types/brands';
import type { Cents } from '../types/brands';
import type { StatementLine, StatementLineKind } from './statement-lines';

export interface StatementBreakdown {
  spending: Cents;
  installments: Cents;
  /** By person, largest first. Owed to the bank, never the user's spending. */
  thirdParties: { counterpart: string; amount: Cents }[];
  thirdPartyTotal: Cents;
  total: Cents;
}

/** What a statement is made of: total = spending + installments + third parties. */
export function statementBreakdown(lines: readonly Pick<StatementLine, 'kind' | 'counterpart' | 'amount'>[]): StatementBreakdown {
  const sum = (kind: StatementLineKind): Cents => add(...lines.filter((l) => l.kind === kind).map((l) => l.amount));
  const byPerson = new Map<string, number>();
  for (const l of lines) {
    if (l.kind === 'third_party' && l.counterpart !== null) byPerson.set(l.counterpart, (byPerson.get(l.counterpart) ?? 0) + l.amount);
  }
  const [spending, installments, thirdPartyTotal] = [sum('spending'), sum('installment'), sum('third_party')];
  return {
    spending, installments, thirdPartyTotal, total: add(spending, installments, thirdPartyTotal),
    thirdParties: [...byPerson].map(([counterpart, amount]) => ({ counterpart, amount: cents(amount) })).sort((a, b) => b.amount - a.amount),
  };
}

export interface OwedParts {
  spending: number;
  installments: number;
  thirdParties: number;
}

/** How a payment of `amount` splits: the user's own spending first, then the installments, then what belongs to others. */
export function takeFrom(owed: OwedParts, amount: number): OwedParts {
  const spending = Math.min(amount, Math.max(0, owed.spending));
  const installments = Math.min(amount - spending, Math.max(0, owed.installments));
  const thirdParties = Math.min(amount - spending - installments, Math.max(0, owed.thirdParties));
  return { spending, installments, thirdParties };
}
