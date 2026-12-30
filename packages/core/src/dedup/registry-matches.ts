import { addMonths, referenceMonthOf, toEpochDays } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import { billOccurrence } from '../occurrences/bills';
import { monthIncome } from '../occurrences/incomes';
import { billPayments, incomeReceipts } from '../projection/project';
import type { HolidaysByYear, Snapshot } from '../projection/snapshot';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';

/** What is about to be recorded. */
export interface RegistryEntry {
  type: 'expense' | 'income';
  amount: Cents;
  date: CivilDate;
  description: string;
}

/** One month of a registered bill or income, still without a payment or a receipt. */
export interface RegistryMatch {
  kind: 'bill' | 'income';
  id: string;
  name: string | null;
  referenceMonth: ReferenceMonth;
  amount: Cents;
  dueAt: CivilDate;
}

type Candidate = RegistryMatch & { sameName: boolean; daysAway: number; amountAway: number };

const DAYS_ACROSS_MONTHS = 10;
const MOST_MATCHES = 3;
const SHORTEST_NAME = 3;

const words = (text: string): string => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** One text has the other, as whole words. */
function sharesName(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)];
  if (x.length < SHORTEST_NAME || y.length < SHORTEST_NAME) return false;
  return ` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `);
}

function billCandidates(s: Snapshot, entry: RegistryEntry, month: ReferenceMonth, holidaysByYear: HolidaysByYear): Candidate[] {
  const year = Number(month.slice(0, 4));
  const holidays = new Set([...holidaysByYear(year), ...holidaysByYear(year + 1)]);
  const payments = billPayments(s);
  return s.bills.flatMap((b) => {
    const occurrence = billOccurrence(b, month, payments, holidays);
    if (occurrence === null || occurrence.paid) return [];
    const sameName = sharesName(b.description, entry.description);
    const amountAway = Math.abs(entry.amount - occurrence.amount);
    if (amountAway !== 0 && !(sameName && amountAway * 2 <= occurrence.amount)) return [];
    return [candidate(entry, { kind: 'bill', id: b.id, name: b.description, referenceMonth: month, amount: occurrence.amount, dueAt: occurrence.due }, sameName)];
  });
}

function incomeCandidates(s: Snapshot, entry: RegistryEntry, month: ReferenceMonth): Candidate[] {
  const receipts = incomeReceipts(s);
  return s.incomes.flatMap((i) => {
    if (i.day === null && month !== referenceMonthOf(entry.date)) return []; // Without a day, only the month says which one it is.
    const expected = monthIncome(i, month, receipts);
    if (expected === null || expected.source === 'received' || expected.amount === 0) return [];
    const enough = entry.amount * 5 >= expected.amount * 4;
    const notTooMuch = expected.source === 'floor' || entry.amount * 5 <= expected.amount * 6;
    if (!enough || !notTooMuch) return [];
    const name = i.description?.trim() || null;
    return [candidate(entry, { kind: 'income', id: i.id, name, referenceMonth: month, amount: expected.amount, dueAt: expected.date }, name !== null && sharesName(name, entry.description))];
  });
}

function candidate(entry: RegistryEntry, match: RegistryMatch, sameName: boolean): Candidate {
  return { ...match, sameName, daysAway: Math.abs(toEpochDays(match.dueAt) - toEpochDays(entry.date)), amountAway: Math.abs(entry.amount - match.amount) };
}

function byLikelihood(a: Candidate, b: Candidate): number {
  return Number(b.sameName) - Number(a.sameName) || a.daysAway - b.daysAway || a.amountAway - b.amountAway || (a.id < b.id ? -1 : 1);
}

/**
 * The registered bills or incomes a transaction may be. The projection already counts them, so recording it apart counts the
 * money twice. Never links anything: only points, and the user answers.
 * - a bill: same amount, or the same name with an amount up to 50% away;
 * - an income: up to 20% away; a variable one, from 80% of its floor on;
 * - due in the month of the transaction or up to 10 days away, and not yet paid or received.
 */
export function registryMatches(s: Snapshot, entry: RegistryEntry, holidaysByYear: HolidaysByYear = nationalBankHolidays): RegistryMatch[] {
  const month = referenceMonthOf(entry.date);
  const candidates = [-1, 0, 1]
    .map((n) => addMonths(month, n))
    .flatMap((m) => (entry.type === 'expense' ? billCandidates(s, entry, m, holidaysByYear) : incomeCandidates(s, entry, m)))
    .filter((x) => x.referenceMonth === month || x.daysAway <= DAYS_ACROSS_MONTHS)
    .sort(byLikelihood);
  const nearest = candidates.filter((x, i) => candidates.findIndex((y) => y.id === x.id) === i);
  return nearest.slice(0, MOST_MATCHES).map(({ kind, id, name, referenceMonth, amount, dueAt }) => ({ kind, id, name, referenceMonth, amount, dueAt }));
}
