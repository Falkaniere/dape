import { addMonths, referenceMonthOf } from '../calendar/dates';
import { billPayments } from '../projection/project';
import type { Snapshot } from '../projection/snapshot';
import type { CivilDate, ReferenceMonth } from '../types/brands';
import { billOccurrence } from './bills';
import type { Bill } from './bills';

/** Up to the same month of next year, so that a yearly bill already paid still has one. */
const MONTHS_AHEAD = 12;
const ANY_DAY: ReadonlySet<CivilDate> = new Set();

/** Months from which the terms of a bill can change: the ones where it is due and not paid, from the current one on. */
export function changeableMonths(s: Snapshot, bill: Bill, today: CivilDate): ReferenceMonth[] {
  const payments = billPayments(s);
  return Array.from({ length: MONTHS_AHEAD + 1 }, (_, i) => addMonths(referenceMonthOf(today), i))
    .filter((month) => billOccurrence(bill, month, payments, ANY_DAY)?.paid === false);
}
