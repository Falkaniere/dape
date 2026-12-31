import { billTerms, formatBrl, monthInWords, referenceMonthOf, upcomingChange } from '@dape/core';
import type { Bill, BillTerms, CivilDate } from '@dape/core';

function describeTerms({ recurrence, dueMonth }: Bill, { amount, dueDay }: BillTerms): string {
  const when = { monthly: `todo dia ${dueDay}`, yearly: `todo ano, dia ${dueDay}/${dueMonth}`, once: `uma vez, dia ${dueDay}` }[recurrence];
  return `${formatBrl(amount)} ${when}`;
}

/** What a bill costs and when it is due, with the next change when there is one. */
export function billDetail(bill: Bill, today: CivilDate): string {
  const month = referenceMonthOf(today);
  const now = describeTerms(bill, billTerms(bill, month));
  const next = upcomingChange(bill, month);
  return next === null ? now : `${now}. A partir de ${monthInWords(next.from)}: ${describeTerms(bill, next)}`;
}
