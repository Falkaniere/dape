import { cents } from '../types/brands';
import type { Cents } from '../types/brands';

export interface DocumentLine {
  /** Negative when it is a credit; null when it could not be read. */
  amount: Cents | null;
  /** `recorded`: the user left it out because the app already has it. `left_out`: it will not be in the app. */
  status: 'checked' | 'recorded' | 'left_out';
}

export interface DocumentCheck {
  checkedSum: Cents;
  recordedSum: Cents;
  /** What the total has and nothing explains: positive when something is missing in the app. null without a total. */
  difference: Cents | null;
}

/** Compares what the document says with what will be in the app. It only measures: no line is ever changed to make it match. */
export function checkDocument({ total, carried, lines }: { total: Cents | null; carried: Cents; lines: readonly DocumentLine[] }): DocumentCheck {
  const sum = (status: DocumentLine['status']): Cents => cents(lines.reduce((t, l) => (l.status === status ? t + (l.amount ?? 0) : t), 0));
  const [checkedSum, recordedSum] = [sum('checked'), sum('recorded')];
  return { checkedSum, recordedSum, difference: total === null ? null : cents(total - carried - checkedSum - recordedSum) };
}
