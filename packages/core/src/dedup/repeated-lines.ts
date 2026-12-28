import type { Cents, CivilDate } from '../types/brands';

export interface ComparableLine {
  date: CivilDate | null;
  amount: Cents | null;
  description: string;
  installment: { number: number; total: number } | null;
}

/**
 * Indexes of the lines equal to an earlier one of the same document: same day, amount, description and installment.
 * Two equal purchases do exist, so this is only a suspicion for the user to decide.
 */
export function repeatedLines(lines: readonly ComparableLine[]): ReadonlySet<number> {
  const seen = new Set<string>();
  const repeated = new Set<number>();
  lines.forEach((l, i) => {
    if (l.date === null || l.amount === null) return;
    const description = l.description.trim().replace(/\s+/g, ' ').toLowerCase();
    const key = JSON.stringify([l.date, l.amount, description, l.installment?.number, l.installment?.total]);
    if (seen.has(key)) repeated.add(i);
    seen.add(key);
  });
  return repeated;
}
