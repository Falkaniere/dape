import { referenceMonthOf } from '../calendar/dates';
import type { Cents, ReferenceMonth, CivilDate } from '../types/brands';

export interface Receivable {
  id: string;
  /** The purchase made for someone else. */
  transactionId: string;
  amount: Cents | null;
  combinedDate: CivilDate | null;
  paidOffAt: CivilDate | null;
}

/** Only the receivable amount with an amount and agreed date, not yet settled, within the month enters the projection. */
export function monthReceivables(
  items: readonly Receivable[],
  comp: ReferenceMonth,
): { id: string; amount: Cents; date: CivilDate }[] {
  const result: { id: string; amount: Cents; date: CivilDate }[] = [];
  for (const item of items) {
    if (item.amount === null || item.combinedDate === null || item.paidOffAt !== null) continue;
    if (referenceMonthOf(item.combinedDate) !== comp) continue;
    result.push({ id: item.id, amount: item.amount, date: item.combinedDate });
  }
  return result;
}
