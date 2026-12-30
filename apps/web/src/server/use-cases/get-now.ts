import {
  OUTLOOK_MONTHS, ZERO, add, balanceOutlook, cardPace, cashToday, hasClosed, leavingMonth, leavingStatements, monthIncome, nationalBankHolidays, paceEstimates, payingIncome, referenceMonthOf,
  statementDepartures, statementOutlook, toEpochDays,
} from '@dape/core';
import type { Cents, CivilDate, MissingData, OutlookStep, ReferenceMonth, Snapshot, SpendingEstimates, StatementOutlook, UnpaidStatement } from '@dape/core';
import { nextBill } from './bills/get-bills';
import { monthlyBills } from './get-reserve';

/** The nearest thing to pay: a bill or a card statement that is already closed. */
export interface DueItem {
  kind: 'bill' | 'statement';
  description: string;
  amount: Cents;
  due: CivilDate;
  /** Negative when overdue. */
  daysLeft: number;
}

export interface StatementHighlight {
  type: 'statement';
  /** Month in which the statements are due. */
  referenceMonth: ReferenceMonth;
  statements: { cardId: string; cardName: string; closesAt: CivilDate; dueAt: CivilDate; paidWith: { type: 'fixed' | 'one_off' | 'variable'; day: number } | null }[];
  /** They leave in the same month and are no longer open, late ones included: they are part of `current`. */
  closedStatements: { cardName: string; amount: Cents; dueAt: CivilDate; overdue: boolean; partlyPaid: boolean }[];
  ceiling: Cents;
  ceilingParts: StatementOutlook['ceilingParts'];
  /** Part of the ceiling that is an estimate of spending outside the card. */
  estimatedInCeiling: StatementOutlook['estimatedInCeiling'];
  /** The sum starts from the last reported balance, not from the end of the previous month. */
  dueThisMonth: boolean;
  current: Cents;
  left: Cents;
  daysToClose: number;
  perDay: Cents;
  /** They add up to `current`. `people` are the nicknames of the third parties. */
  parts: StatementOutlook['currentParts'];
  /** What the open statements usually take per day and how the month ends if it goes on; null without history. */
  pace: { perDay: Cents; monthEnd: Cents } | null;
  cardsWithoutPace: string[];
  dueDateShortfall: Cents;
  /** The first month before the one of the statement that ends below zero: the ceiling says nothing about it. */
  monthShortfall: NowMonthEnd | null;
}

/** How the current month ends. `estimate`: spending that has not happened yet, already taken from `endBalance`. */
export interface NowMonthEnd {
  referenceMonth: ReferenceMonth;
  endBalance: Cents;
  estimate: Cents;
}

export interface MissingHighlight {
  type: 'missing';
  missing: MissingData[];
  known: { income: { amount: Cents; day: number | null } | null; bills: Cents; balance: Cents | null };
  /** How the current month ends, when only the card is missing: it is the answer for who does not use one. */
  monthEnd: NowMonthEnd | null;
  /** False when the user said they use no credit card. */
  usesCard: boolean;
}

/** The answer for who does not use a credit card. */
export interface MonthEndHighlight extends NowMonthEnd {
  type: 'month_end';
  /** No income was ever informed: the screen has to say that none was counted. */
  withoutIncome: boolean;
}

export type NowHighlight = StatementHighlight | MonthEndHighlight | MissingHighlight | { type: 'incomplete'; questions: string[] };

export interface Now {
  balance: Cents | null;
  nextDue: DueItem | null;
  highlight: NowHighlight;
}

const dayOf = (date: CivilDate): number => Number(date.slice(8, 10));
const cardNameIn = (s: Snapshot) => (id: string): string => s.cards.find((c) => c.id === id)?.name ?? '';

function nextDue(s: Snapshot, today: CivilDate, leaving: readonly UnpaidStatement[]): DueItem | null {
  const bill = nextBill(s, today);
  const nameOf = cardNameIn(s);
  const statements = leaving
    .filter((f) => hasClosed(f.closesAt, today))
    .map((f): DueItem => ({ kind: 'statement', description: `Fatura ${nameOf(f.cardId)}`, amount: f.owed, due: f.dueAt, daysLeft: toEpochDays(f.dueAt) - toEpochDays(today) }));
  const bills: DueItem[] = bill === null ? [] : [{ kind: 'bill', description: bill.name, amount: bill.amount, due: bill.dueAt, daysLeft: toEpochDays(bill.dueAt) - toEpochDays(today) }];
  return [...bills, ...statements].sort((a, b) => a.daysLeft - b.daysLeft)[0] ?? null;
}

const monthEndOf = (step: OutlookStep): NowMonthEnd => ({
  referenceMonth: step.referenceMonth, endBalance: step.endBalance, estimate: add(step.parts.accountEstimate, step.parts.cardEstimate),
});

/** The daily habit of the cards with an open statement; one without history adds nothing and the screen names it. */
function openPerDay(s: Snapshot, today: CivilDate, { statements }: StatementOutlook): Cents {
  const open = new Set(statements.map((o) => o.cardId));
  return add(...s.cards.filter((c) => open.has(c.id)).map((c) => cardPace(s, c, today, nationalBankHolidays)?.perDay ?? ZERO));
}

function statementHighlight(s: Snapshot, today: CivilDate, outlook: StatementOutlook, estimates: SpendingEstimates, leaving: readonly UnpaidStatement[]): StatementHighlight {
  const step = outlook.steps.find((x) => x.referenceMonth === outlook.referenceMonth);
  if (!step) throw new Error('The statement is due outside the outlook');
  const short = outlook.steps.find((x) => x.referenceMonth < outlook.referenceMonth && x.endBalance < 0);
  const nameOf = cardNameIn(s);
  const isOpen = (cardId: string, month: ReferenceMonth): boolean => outlook.statements.some((o) => o.cardId === cardId && o.referenceMonth === month);
  const closed = leaving.filter((f) => hasClosed(f.closesAt, today) && leavingMonth(f.dueAt, today) === outlook.referenceMonth && !isOpen(f.cardId, f.referenceMonth));
  const departure = statementDepartures(s, nationalBankHolidays);
  const paidOf = (f: UnpaidStatement): Cents => departure(f.cardId, f.referenceMonth)?.advance ?? ZERO;
  return {
    type: 'statement',
    referenceMonth: outlook.referenceMonth,
    statements: outlook.statements.map(({ cardId, closesAt, dueAt }) => {
      const income = payingIncome(s, dueAt);
      const type = s.incomes.find((i) => i.id === income?.incomeId)?.type;
      return { cardId, cardName: nameOf(cardId), closesAt, dueAt, paidWith: income === null || type === undefined ? null : { type, day: dayOf(income.date) } };
    }),
    closedStatements: closed.map((f) => ({ cardName: nameOf(f.cardId), amount: f.owed, dueAt: f.dueAt, overdue: f.dueAt < today, partlyPaid: paidOf(f) > 0 })),
    ceiling: outlook.ceiling,
    ceilingParts: outlook.ceilingParts,
    estimatedInCeiling: outlook.estimatedInCeiling,
    dueThisMonth: outlook.referenceMonth === referenceMonthOf(today),
    current: outlook.current,
    left: outlook.left,
    daysToClose: outlook.daysToClose,
    perDay: outlook.perDay,
    parts: outlook.currentParts,
    pace: outlook.projected === null ? null : { perDay: openPerDay(s, today, outlook), monthEnd: step.endBalance },
    cardsWithoutPace: estimates.cardsWithoutPace.map(nameOf),
    dueDateShortfall: outlook.dueDateShortfall,
    monthShortfall: short === undefined ? null : monthEndOf(short),
  };
}

/** Without a card there is no ceiling: the answer is how the month ends, and only the balance is needed for it. */
function noCardHighlight(s: Snapshot, today: CivilDate, estimates: SpendingEstimates, balance: Cents | null): NowHighlight {
  if (balance === null) return { type: 'missing', missing: ['balance'], known: knownData(s, today, balance), monthEnd: null, usesCard: false };
  const outlook = balanceOutlook(s, today, estimates, 1);
  if (outlook.type === 'incomplete') return { type: 'incomplete', questions: outlook.pendingItems.map((p) => p.description) };
  return { type: 'month_end', ...monthEndOf(outlook.steps[0] as OutlookStep), withoutIncome: s.incomes.length === 0 };
}

function missingHighlight(s: Snapshot, today: CivilDate, estimates: SpendingEstimates, missing: MissingData[], balance: Cents | null): MissingHighlight {
  const outlook = missing.length === 1 && missing[0] === 'card' ? balanceOutlook(s, today, estimates, 1) : null;
  const step = outlook?.type === 'complete' ? outlook.steps[0] : undefined;
  return { type: 'missing', missing, known: knownData(s, today, balance), monthEnd: step ? monthEndOf(step) : null, usesCard: true };
}

function knownData(s: Snapshot, today: CivilDate, balance: Cents | null): MissingHighlight['known'] {
  const month = referenceMonthOf(today);
  const incomes = s.incomes.flatMap((i) => monthIncome(i, month, []) ?? []);
  const days = new Set(incomes.map((i) => dayOf(i.date)));
  const [day] = days;
  return {
    income: incomes.length === 0 ? null : { amount: incomes.reduce((t, i) => (t + i.amount) as Cents, 0 as Cents), day: days.size === 1 ? (day ?? null) : null },
    bills: monthlyBills(s, today),
    balance,
  };
}

/** Agora screen: how much still fits in the open statement, or what is missing to know it. Every number comes from the core. */
export function getNow(s: Snapshot, today: CivilDate, { noCard = false }: { noCard?: boolean } = {}): Now {
  const estimates = paceEstimates(s, today, OUTLOOK_MONTHS);
  const outlook = statementOutlook(s, today, estimates);
  const leaving = leavingStatements(s, today, nationalBankHolidays);
  const balance = cashToday(s, today);
  const highlight: NowHighlight =
    outlook.type === 'complete' ? statementHighlight(s, today, outlook, estimates, leaving)
    : outlook.type === 'missing' && noCard && outlook.missing.includes('card') ? noCardHighlight(s, today, estimates, balance)
    : outlook.type === 'missing' ? missingHighlight(s, today, estimates, outlook.missing, balance)
    : { type: 'incomplete', questions: outlook.pendingItems.map((p) => p.description) };
  return { balance, nextDue: nextDue(s, today, leaving), highlight };
}
