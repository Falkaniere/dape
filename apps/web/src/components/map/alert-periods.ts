import { addMonths, monthInWords } from '@dape/core';
import type { ReferenceMonth, Step } from '@dape/core';

export interface AlertPeriod {
  type: string;
  months: ReferenceMonth[];
}

/** One entry per type of alert, with every month it shows up in. */
export function alertPeriods(steps: readonly Step[]): AlertPeriod[] {
  const byType = new Map<string, ReferenceMonth[]>();
  for (const { alerts, referenceMonth } of steps) {
    for (const type of alerts) byType.set(type, [...(byType.get(type) ?? []), referenceMonth]);
  }
  return [...byType].map(([type, months]) => ({ type, months }));
}

/** "Em março de 2027", "De janeiro a março de 2027" or, with gaps, "Em 3 meses entre … e …". */
export function periodInWords(months: readonly ReferenceMonth[]): string {
  const first = months[0] as ReferenceMonth;
  const last = months[months.length - 1] as ReferenceMonth;
  if (months.length === 1) return `Em ${monthInWords(first)}`;
  if (addMonths(first, months.length - 1) !== last) return `Em ${months.length} meses entre ${monthInWords(first)} e ${monthInWords(last)}`;
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  return `De ${sameYear ? (monthInWords(first).split(' de ')[0] as string) : monthInWords(first)} a ${monthInWords(last)}`;
}
