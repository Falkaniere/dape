import { cents } from '../types/brands';
import type { Cents } from '../types/brands';
import type { StatementLine } from './statement-lines';

export interface CategoryTotal {
  /** null: spending the user has not classified yet. */
  category: string | null;
  spent: Cents;
  ceiling: Cents | null;
  /** Ceiling minus spent: negative when it went over. */
  left: Cents | null;
}

function compare(a: CategoryTotal, b: CategoryTotal): number {
  if ((a.category === null) !== (b.category === null)) return a.category === null ? 1 : -1;
  const over = (t: CategoryTotal): number => Math.min(0, t.left ?? 0);
  return over(a) - over(b) || b.spent - a.spent;
}

/** Spending of the statement by category against each ceiling: over the ceiling first. Installments and third parties never enter. */
export function categoryTotals(lines: readonly Pick<StatementLine, 'kind' | 'category' | 'amount'>[], ceilings: ReadonlyMap<string, Cents>): CategoryTotal[] {
  const spent = new Map<string | null, number>([...ceilings.keys()].map((category) => [category, 0]));
  for (const l of lines) {
    if (l.kind === 'spending') spent.set(l.category, (spent.get(l.category) ?? 0) + l.amount);
  }
  return [...spent].map(([category, amount]): CategoryTotal => {
    const ceiling = category === null ? null : (ceilings.get(category) ?? null);
    return { category, spent: cents(amount), ceiling, left: ceiling === null ? null : cents(ceiling - amount) };
  }).sort(compare);
}
