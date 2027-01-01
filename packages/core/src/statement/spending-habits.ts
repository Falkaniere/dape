import { addDays, addMonths } from '../calendar/dates';
import { medianOfRatios } from '../money/median-of-ratios';
import type { CardSnapshot, HolidaysByYear, Snapshot } from '../projection/snapshot';
import { cents } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';
import { completeCycles } from './spending-pace';
import type { CompleteCycle } from './spending-pace';

/** What the last 3 complete statements of a card have in common. Only the user's own purchases: no installments, bills or third parties. */
export interface SpendingHabits {
  /** Oldest first. */
  months: ReferenceMonth[];
  /** Usual spending of one statement: the amount the projection repeats. */
  perCycle: Cents;
  /** Sum of the statements. */
  total: Cents;
  /** Sum of the statements by category, largest first. */
  categories: { category: string; amount: Cents }[];
  uncategorized: Cents;
  /** Spent in the first 7 days of each cycle, summed. */
  firstWeek: Cents;
  /** Charged once in every statement, with about the same amount. `amount` is the latest. */
  recurring: { description: string; amount: Cents }[];
}

const STATEMENTS = 3;
const WEEK = 7;
/** Largest difference between the amounts of a repeated charge: 1/10 of the largest. */
const SAME_AMOUNT = 10;
const SHORTEST_NAME = 3;

interface Charge {
  name: string;
  description: string;
  date: CivilDate;
  amount: Cents;
}

/** Banks add codes and dates to the name: only the letters tell a merchant. */
const nameOf = (description: string): string => description.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const sum = (amounts: readonly number[]): Cents => cents(amounts.reduce((t, a) => t + a, 0));

function chargesOf(s: Snapshot, cycle: CompleteCycle): Charge[] {
  const byId = new Map(s.transactions.map((t) => [t.id, t]));
  return cycle.spending.flatMap((l) => {
    const t = byId.get(l.transactionId);
    return t === undefined ? [] : [{ name: nameOf(t.description), description: t.description, date: t.date, amount: l.amount }];
  });
}

/** `cycles`: newest first. */
function recurringCharges(cycles: readonly Charge[][]): SpendingHabits['recurring'] {
  const [latest = [], ...older] = cycles;
  return latest.flatMap((charge) => {
    if (charge.name.length < SHORTEST_NAME || charge.amount <= 0) return [];
    const each = [latest, ...older].map((charges) => charges.filter((x) => x.name === charge.name));
    if (each.some((found) => found.length !== 1)) return [];
    const amounts = each.flat().map((x) => x.amount);
    const largest = Math.max(...amounts);
    return (largest - Math.min(...amounts)) * SAME_AMOUNT <= largest ? [{ description: charge.description, amount: charge.amount }] : [];
  }).sort((a, b) => b.amount - a.amount);
}

/** Statements missing between the complete ones, oldest first. */
export function missingStatements(cycles: readonly Pick<CompleteCycle, 'referenceMonth'>[]): ReferenceMonth[] {
  const months = cycles.map((x) => x.referenceMonth).sort();
  const [first] = months;
  const last = months.at(-1);
  const missing: ReferenceMonth[] = [];
  if (first === undefined || last === undefined) return missing;
  for (let month = addMonths(first, 1); month < last; month = addMonths(month, 1)) if (!months.includes(month)) missing.push(month);
  return missing;
}

/** Null while there are not 3 complete statements in a row: fewer, or with one missing, are not a pattern. */
export function spendingHabits(s: Snapshot, card: CardSnapshot, today: CivilDate, holidaysByYear: HolidaysByYear): SpendingHabits | null {
  const cycles = completeCycles(s, card, today, holidaysByYear);
  const perCycle = medianOfRatios(cycles.map((x) => ({ amount: x.amount, days: 1 })), 1);
  if (cycles.length < STATEMENTS || missingStatements(cycles).length > 0 || perCycle === null) return null;

  const charges = cycles.map((x) => chargesOf(s, x));
  const lines = cycles.flatMap((x) => x.spending);
  const byCategory = new Map<string | null, number>();
  for (const l of lines) byCategory.set(l.category, (byCategory.get(l.category) ?? 0) + l.amount);
  const inFirstWeek = cycles.flatMap((cycle, i) => (charges[i] ?? []).filter((x) => x.date >= cycle.opensAt && x.date < addDays(cycle.opensAt, WEEK)));
  return {
    months: cycles.map((x) => x.referenceMonth).reverse(),
    perCycle,
    total: sum(lines.map((l) => l.amount)),
    categories: [...byCategory].flatMap(([category, amount]) => (category === null || amount <= 0 ? [] : [{ category, amount: cents(amount) }])).sort((a, b) => b.amount - a.amount),
    uncategorized: cents(byCategory.get(null) ?? 0),
    firstWeek: sum(inFirstWeek.map((x) => x.amount)),
    recurring: recurringCharges(charges),
  };
}
