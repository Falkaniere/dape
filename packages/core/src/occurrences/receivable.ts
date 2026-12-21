import { periodOf } from '../calendar/dates';
import type { Cents, Period, DateCivil } from '../types/brands';

export interface Receivable {
  id: string;
  value: Cents | null;
  dateCombined: DateCivil | null;
  settledAt: DateCivil | null;
}

/** Only a receivable with a value and an agreed date, not yet settled, in the month enters the projection. */
export function monthReceivable(
  items: readonly Receivable[],
  comp: Period,
): { id: string; value: Cents; date: DateCivil }[] {
  const result: { id: string; value: Cents; date: DateCivil }[] = [];
  for (const item of items) {
    if (item.value === null || item.dateCombined === null || item.settledAt !== null) continue;
    if (periodOf(item.dateCombined) !== comp) continue;
    result.push({ id: item.id, value: item.value, date: item.dateCombined });
  }
  return result;
}
