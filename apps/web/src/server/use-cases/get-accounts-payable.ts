import {
  MONTH_NAMES, referenceMonthOf, weekDay, nationalBankHolidays, billOccurrence, addMonths, lastDay, toEpochDays,
} from '@dape/core';
import type { Cents, ReferenceMonth, CivilDate, Snapshot } from '@dape/core';

export interface ItemAPagar {
  billId: string;
  description: string;
  amount: Cents;
  due: CivilDate;
  day: number;
  weekDay: 'dom' | 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sáb';
  /** Days from today to the due date; negative when overdue. */
  daysLeft: number;
}
export interface PayablePeriod {
  title: string;
  total: Cents;
  items: ItemAPagar[];
}
export interface InstallmentItem {
  transactionId: string;
  description: string;
  installmentAmount: Cents;
  remaining: number;
  endAt: ReferenceMonth;
}
export interface InstallmentsSummary {
  title: string;
  monthlyTotal: Cents;
  monthWithoutInstallments: ReferenceMonth | null;
  items: InstallmentItem[];
  timeline: { referenceMonth: ReferenceMonth; active: string[] }[];
}
export interface AccountsPayable {
  periods: PayablePeriod[];
  installments: InstallmentsSummary;
}

const DAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;
const IN_WORDS = ['', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
const TIMELINE_MONTHS = 12;

function monthName(c: ReferenceMonth): string {
  return MONTH_NAMES[Number(c.slice(5, 7)) - 1] as string;
}

function period(title: string, items: ItemAPagar[]): PayablePeriod | null {
  if (items.length === 0) return null;
  const sorted = [...items].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.description < b.description ? -1 : 1));
  return { title, items: sorted, total: sorted.reduce((t, i) => (t + i.amount) as Cents, 0 as Cents) };
}

function accountsByPeriod(s: Snapshot, today: CivilDate): PayablePeriod[] {
  const current = referenceMonthOf(today);
  const next = addMonths(current, 1);
  const payments = s.transactions.flatMap((l) => (l.billId !== null && l.referenceMonth !== null ? [{ billId: l.billId, referenceMonth: l.referenceMonth }] : []));
  const holidays = new Set<CivilDate>([...nationalBankHolidays(Number(current.slice(0, 4))), ...nationalBankHolidays(Number(current.slice(0, 4)) + 1)]);

  const all: ItemAPagar[] = [];
  for (const comp of [current, next]) {
    for (const c of s.bills) {
      const o = billOccurrence(c, comp, payments, holidays);
      if (o === null || o.paid) continue;
      all.push({ billId: c.id, description: c.description, amount: o.amount, due: o.due, day: Number(o.due.slice(8, 10)), weekDay: DAYS[weekDay(o.due)] as ItemAPagar['weekDay'], daysLeft: toEpochDays(o.due) - toEpochDays(today) });
    }
  }
  const monthOf = (d: CivilDate) => referenceMonthOf(d);
  const expired = all.filter((i) => i.due < today);
  const untilTheEnd = all.filter((i) => i.due >= today && monthOf(i.due) === current);
  const inNextMonth = all.filter((i) => monthOf(i.due) === next);
  const nextMonth = monthName(next);

  return [
    period('Já venceram e ainda não foram pagas', expired),
    period(`Até ${Number(lastDay(current).slice(8, 10))} de ${monthName(current)}`, untilTheEnd),
    period(`Começo de ${nextMonth}`, inNextMonth.filter((i) => i.day <= 15)),
    period(`Fim de ${nextMonth}`, inNextMonth.filter((i) => i.day > 15)),
  ].filter((p): p is PayablePeriod => p !== null);
}

function installmentsSummary(s: Snapshot, today: CivilDate): InstallmentsSummary {
  const current = referenceMonthOf(today);
  const items: InstallmentItem[] = [];
  const referenceMonthsByTransaction = new Map<string, Set<ReferenceMonth>>();
  for (const l of s.transactions) {
    if (l.type !== 'expense' || l.nInstallments <= 1) continue;
    const remaining = s.installments.filter((p) => p.transactionId === l.id && p.referenceMonth >= current).sort((a, b) => a.number - b.number);
    const first = remaining[0];
    const last = remaining[remaining.length - 1];
    if (!first || !last) continue;
    items.push({ transactionId: l.id, description: l.description, installmentAmount: first.amount, remaining: remaining.length, endAt: last.referenceMonth });
    referenceMonthsByTransaction.set(l.id, new Set(remaining.map((p) => p.referenceMonth)));
  }
  items.sort((a, b) => (a.endAt < b.endAt ? -1 : a.endAt > b.endAt ? 1 : 0));
  if (items.length === 0) return { title: '', monthlyTotal: 0 as Cents, monthWithoutInstallments: null, items, timeline: [] };

  const other = items.length - 1;
  const title = other === 0 ? (items[0] as InstallmentItem).description : `${(items[0] as InstallmentItem).description} e mais ${other < IN_WORDS.length ? IN_WORDS[other] : String(other)}`;
  const lastMonth = items.reduce((m, i) => (i.endAt > m ? i.endAt : m), current);
  return {
    title,
    monthlyTotal: items.reduce((t, i) => (t + i.installmentAmount) as Cents, 0 as Cents),
    monthWithoutInstallments: addMonths(lastMonth, 1),
    items,
    timeline: Array.from({ length: TIMELINE_MONTHS }, (_, k) => {
      const referenceMonth = addMonths(current, k);
      return { referenceMonth, active: items.filter((i) => referenceMonthsByTransaction.get(i.transactionId)?.has(referenceMonth)).map((i) => i.transactionId) };
    }),
  };
}

/** The unpaid bill to look at first: the oldest overdue one or, without any, the nearest. */
export function nextBill(a: AccountsPayable): ItemAPagar | null {
  return a.periods[0]?.items[0] ?? null;
}

/** Accounts screen: what is left to pay (by period, only bills not yet paid) and the installments with the month they end. */
export function getAccountsPayable(s: Snapshot, today: CivilDate): AccountsPayable {
  return { periods: accountsByPeriod(s, today), installments: installmentsSummary(s, today) };
}
