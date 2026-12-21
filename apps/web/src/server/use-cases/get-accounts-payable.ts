import {
  MONTHS_NAMES, periodOf, weekDay, holidaysBankingNational, occurrenceCommitment, addMonths, lastDay,
} from '@dape/core';
import type { Cents, Period, DateCivil, Snapshot } from '@dape/core';

export interface ItemPayable {
  commitmentId: string;
  description: string;
  value: Cents;
  due: DateCivil;
  day: number;
  weekDay: 'dom' | 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sáb';
}
export interface PeriodPayable {
  title: string;
  total: Cents;
  items: ItemPayable[];
}
export interface ItemInstallment {
  entryId: string;
  description: string;
  valueInstallment: Cents;
  remaining: number;
  endAt: Period;
}
export interface SummaryInstallments {
  title: string;
  totalMonthly: Cents;
  monthWithoutInstallments: Period | null;
  items: ItemInstallment[];
  timeLine: { period: Period; active: string[] }[];
}
export interface AccountsPayable {
  periods: PeriodPayable[];
  installments: SummaryInstallments;
}

const Days = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;
const IN_WORDS = ['', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
const TIME_LINE_MONTHS = 12;

function monthName(c: Period): string {
  return MONTHS_NAMES[Number(c.slice(5, 7)) - 1] as string;
}

function period(title: string, items: ItemPayable[]): PeriodPayable | null {
  if (items.length === 0) return null;
  const sorted = [...items].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.description < b.description ? -1 : 1));
  return { title, items: sorted, total: sorted.reduce((t, i) => (t + i.value) as Cents, 0 as Cents) };
}

function accountsByPeriod(s: Snapshot, today: DateCivil): PeriodPayable[] {
  const current = periodOf(today);
  const next = addMonths(current, 1);
  const paid = s.entries.flatMap((l) => (l.commitmentId !== null && l.period !== null ? [{ commitmentId: l.commitmentId, period: l.period }] : []));
  const holidays = new Set<DateCivil>([...holidaysBankingNational(Number(current.slice(0, 4))), ...holidaysBankingNational(Number(current.slice(0, 4)) + 1)]);

  const all: ItemPayable[] = [];
  for (const comp of [current, next]) {
    for (const c of s.commitments) {
      const o = occurrenceCommitment(c, comp, paid, holidays);
      if (o === null || o.paid) continue;
      all.push({ commitmentId: c.id, description: c.description, value: o.value, due: o.due, day: Number(o.due.slice(8, 10)), weekDay: Days[weekDay(o.due)] as ItemPayable['weekDay'] });
    }
  }
  const monthOf = (d: DateCivil) => periodOf(d);
  const overdue = all.filter((i) => i.due < today);
  const untilEnd = all.filter((i) => i.due >= today && monthOf(i.due) === current);
  const inMonthNext = all.filter((i) => monthOf(i.due) === next);
  const monthNext = monthName(next);

  return [
    period('Já venceram e ainda não foram pagas', overdue),
    period(`Até ${Number(lastDay(current).slice(8, 10))} de ${monthName(current)}`, untilEnd),
    period(`Começo de ${monthNext}`, inMonthNext.filter((i) => i.day <= 15)),
    period(`Fim de ${monthNext}`, inMonthNext.filter((i) => i.day > 15)),
  ].filter((p): p is PeriodPayable => p !== null);
}

function installmentsSummary(s: Snapshot, today: DateCivil): SummaryInstallments {
  const current = periodOf(today);
  const items: ItemInstallment[] = [];
  const periodsByEntry = new Map<string, Set<Period>>();
  for (const l of s.entries) {
    if (l.type !== 'expense' || l.nInstallments <= 1) continue;
    const remaining = s.installments.filter((p) => p.entryId === l.id && p.period >= current).sort((a, b) => a.number - b.number);
    const first = remaining[0];
    const last = remaining[remaining.length - 1];
    if (!first || !last) continue;
    items.push({ entryId: l.id, description: l.description, valueInstallment: first.value, remaining: remaining.length, endAt: last.period });
    periodsByEntry.set(l.id, new Set(remaining.map((p) => p.period)));
  }
  items.sort((a, b) => (a.endAt < b.endAt ? -1 : a.endAt > b.endAt ? 1 : 0));
  if (items.length === 0) return { title: '', totalMonthly: 0 as Cents, monthWithoutInstallments: null, items, timeLine: [] };

  const other = items.length - 1;
  const title = other === 0 ? (items[0] as ItemInstallment).description : `${(items[0] as ItemInstallment).description} e mais ${other < IN_WORDS.length ? IN_WORDS[other] : String(other)}`;
  const lastMonth = items.reduce((m, i) => (i.endAt > m ? i.endAt : m), current);
  return {
    title,
    totalMonthly: items.reduce((t, i) => (t + i.valueInstallment) as Cents, 0 as Cents),
    monthWithoutInstallments: addMonths(lastMonth, 1),
    items,
    timeLine: Array.from({ length: TIME_LINE_MONTHS }, (_, k) => {
      const period = addMonths(current, k);
      return { period, active: items.filter((i) => periodsByEntry.get(i.entryId)?.has(period)).map((i) => i.entryId) };
    }),
  };
}

/** Accounts screen: what is left to pay (by period, only commitments not yet paid) and the installments with the month they end. */
export function getAccountsPayable(s: Snapshot, today: DateCivil): AccountsPayable {
  return { periods: accountsByPeriod(s, today), installments: installmentsSummary(s, today) };
}
