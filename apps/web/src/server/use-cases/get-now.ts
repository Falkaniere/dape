import {
  OUTLOOK_MONTHS, balanceOutlook, calculatedStatements, cashToday, monthIncome, nationalBankHolidays, paceEstimates, payingIncome, referenceMonthOf,
  statementBreakdown, statementOutlook, toEpochDays, unpaidStatements,
} from '@dape/core';
import type { Cents, CivilDate, MissingData, ReferenceMonth, Snapshot, SpendingEstimates, StatementOutlook, UnpaidStatement } from '@dape/core';
import { getAccountsPayable, nextBill } from './get-accounts-payable';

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
  statements: { cardName: string; closesAt: CivilDate; dueAt: CivilDate; paidWith: { type: 'fixed' | 'one_off' | 'variable'; day: number } | null }[];
  /** Due in the same month and no longer open: they are part of `current`. */
  closedStatements: { cardName: string; amount: Cents; dueAt: CivilDate }[];
  ceiling: Cents;
  ceilingParts: StatementOutlook['ceilingParts'] & { accountEstimate: Cents };
  current: Cents;
  left: Cents;
  daysToClose: number;
  perDay: Cents;
  /** They add up to `current`. `people` are the nicknames of the third parties. */
  parts: { spending: Cents; installments: Cents; thirdParties: Cents; people: string[] };
  /** Only when the estimate goes above the ceiling. */
  pace: { cycles: number; excess: Cents; monthEnd: Cents } | null;
  cardsWithoutPace: string[];
  dueDateShortfall: Cents;
}

export interface MissingHighlight {
  type: 'missing';
  missing: MissingData[];
  known: { income: { amount: Cents; day: number | null } | null; bills: Cents; balance: Cents | null };
  /** How the current month ends, when only the card is missing: it is the answer for who does not use one. */
  monthEnd: { referenceMonth: ReferenceMonth; endBalance: Cents } | null;
}

export type NowHighlight = StatementHighlight | MissingHighlight | { type: 'incomplete'; questions: string[] };

export interface Now {
  balance: Cents | null;
  nextDue: DueItem | null;
  highlight: NowHighlight;
}

const dayOf = (date: CivilDate): number => Number(date.slice(8, 10));
const cardNameIn = (s: Snapshot) => (id: string): string => s.cards.find((c) => c.id === id)?.name ?? '';

function nextDue(s: Snapshot, today: CivilDate, unpaid: readonly UnpaidStatement[]): DueItem | null {
  const bill = nextBill(getAccountsPayable(s, today));
  const nameOf = cardNameIn(s);
  const statements = unpaid
    .filter((f) => f.closesAt < today && referenceMonthOf(f.dueAt) >= referenceMonthOf(today))
    .map((f): DueItem => ({ kind: 'statement', description: `Fatura ${nameOf(f.cardId)}`, amount: f.owed, due: f.dueAt, daysLeft: toEpochDays(f.dueAt) - toEpochDays(today) }));
  const bills: DueItem[] = bill === null ? [] : [{ kind: 'bill', description: bill.description, amount: bill.amount, due: bill.due, daysLeft: bill.daysLeft }];
  return [...bills, ...statements].sort((a, b) => a.daysLeft - b.daysLeft)[0] ?? null;
}

function statementHighlight(s: Snapshot, outlook: StatementOutlook, estimates: SpendingEstimates, unpaid: readonly UnpaidStatement[]): StatementHighlight {
  const step = outlook.steps.find((x) => x.referenceMonth === outlook.referenceMonth);
  if (!step) throw new Error('The statement is due outside the outlook');
  const nameOf = cardNameIn(s);
  const isOpen = (cardId: string, month: ReferenceMonth): boolean => outlook.statements.some((o) => o.cardId === cardId && o.referenceMonth === month);
  const closed = unpaid.filter((f) => referenceMonthOf(f.dueAt) === outlook.referenceMonth && !isOpen(f.cardId, f.referenceMonth));
  const inMonth = [...outlook.statements, ...closed];
  const lines = calculatedStatements(s, nationalBankHolidays)
    .filter((f) => inMonth.some((o) => o.cardId === f.cardId && o.referenceMonth === f.referenceMonth))
    .flatMap((f) => f.lines);
  return {
    type: 'statement',
    referenceMonth: outlook.referenceMonth,
    statements: outlook.statements.map(({ cardId, closesAt, dueAt }) => {
      const income = payingIncome(s, dueAt);
      const type = s.incomes.find((i) => i.id === income?.incomeId)?.type;
      return { cardName: nameOf(cardId), closesAt, dueAt, paidWith: income === null || type === undefined ? null : { type, day: dayOf(income.date) } };
    }),
    closedStatements: closed.map((f) => ({ cardName: nameOf(f.cardId), amount: f.owed, dueAt: f.dueAt })),
    ceiling: outlook.ceiling,
    ceilingParts: { ...outlook.ceilingParts, accountEstimate: step.parts.accountEstimate },
    current: outlook.current,
    left: outlook.left,
    daysToClose: outlook.daysToClose,
    perDay: outlook.perDay,
    parts: {
      spending: step.parts.cardSpending, installments: step.parts.installments, thirdParties: step.parts.thirdParties,
      people: statementBreakdown(lines).thirdParties.map((p) => p.counterpart),
    },
    pace: outlook.projected !== null && step.endBalance < 0 ? { cycles: estimates.cycles, excess: (-step.endBalance) as Cents, monthEnd: step.endBalance } : null,
    cardsWithoutPace: estimates.cardsWithoutPace.map(nameOf),
    dueDateShortfall: outlook.dueDateShortfall,
  };
}

function missingHighlight(s: Snapshot, today: CivilDate, estimates: SpendingEstimates, missing: MissingData[], balance: Cents | null): MissingHighlight {
  const month = referenceMonthOf(today);
  const incomes = s.incomes.flatMap((i) => monthIncome(i, month, []) ?? []);
  const days = new Set(incomes.map((i) => dayOf(i.date)));
  const [day] = days;
  const outlook = missing.length === 1 && missing[0] === 'card' ? balanceOutlook(s, today, estimates, 1) : null;
  const step = outlook?.type === 'complete' ? outlook.steps[0] : undefined;
  return {
    type: 'missing',
    missing,
    known: {
      income: incomes.length === 0 ? null : { amount: incomes.reduce((t, i) => (t + i.amount) as Cents, 0 as Cents), day: days.size === 1 ? (day ?? null) : null },
      bills: s.bills.filter((b) => b.recurrence === 'monthly' && (b.end === null || b.end >= today)).reduce((t, b) => (t + b.amount) as Cents, 0 as Cents),
      balance,
    },
    monthEnd: step ? { referenceMonth: step.referenceMonth, endBalance: step.endBalance } : null,
  };
}

/** Agora screen: how much still fits in the open statement, or what is missing to know it. Every number comes from the core. */
export function getNow(s: Snapshot, today: CivilDate): Now {
  const estimates = paceEstimates(s, today, OUTLOOK_MONTHS);
  const outlook = statementOutlook(s, today, estimates);
  const unpaid = unpaidStatements(s, nationalBankHolidays);
  const balance = cashToday(s, today);
  const highlight: NowHighlight =
    outlook.type === 'complete' ? statementHighlight(s, outlook, estimates, unpaid)
    : outlook.type === 'missing' ? missingHighlight(s, today, estimates, outlook.missing, balance)
    : { type: 'incomplete', questions: outlook.pendingItems.map((p) => p.description) };
  return { balance, nextDue: nextDue(s, today, unpaid), highlight };
}
