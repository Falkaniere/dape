import { cents } from '../types/brands';
import type { Cents } from '../types/brands';

export interface DocumentLine {
  /** Negative when it is a credit; null when it could not be read. */
  amount: Cents | null;
  /** It will be in the app. */
  checked: boolean;
  /** What the app already has and this line may repeat (a transaction, or one of its installments). */
  recordedAs: string | null;
}

export interface DocumentCheck {
  checkedSum: Cents;
  /** Unchecked lines that the app already has. */
  recordedSum: Cents;
  /** Unchecked lines that nothing in the app explains. */
  leftOutSum: Cents;
  /** What the total has and nothing explains: positive when something is missing in the app. null without a total. */
  difference: Cents | null;
}

/**
 * Compares what the document says with what will be in the app. It only measures: no line is ever changed to make it match.
 * Each thing recorded explains one line only: three equal trips are not in the app because one of them is.
 */
export function checkDocument({ total, carried, lines }: { total: Cents | null; carried: Cents; lines: readonly DocumentLine[] }): DocumentCheck {
  const explained = new Set<string>();
  let [checked, recorded, leftOut] = [0, 0, 0];
  for (const line of lines) {
    const amount = line.amount ?? 0;
    if (line.checked) checked += amount;
    else if (line.recordedAs !== null && !explained.has(line.recordedAs)) {
      explained.add(line.recordedAs);
      recorded += amount;
    } else leftOut += amount;
  }
  return {
    checkedSum: cents(checked), recordedSum: cents(recorded), leftOutSum: cents(leftOut),
    difference: total === null ? null : cents(total - carried - checked - recorded),
  };
}
