import { OUTLOOK_MONTHS, addMonths, balanceOutlook, balanceTurns, cashToday, monthIncome, outlookMarks, paceEstimates, referenceMonthOf, statementOutlook } from '@dape/core';
import type { BalanceTurns, Cents, CivilDate, MissingData, OutlookMarks, OutlookStep, ReferenceMonth, Snapshot, SpendingEstimates, StatementOutlook } from '@dape/core';
import { getReserve } from './get-reserve';

/** The same months if the open statements stop at the ceiling or, when they are already above it, where they are. */
export interface CeilingScenario {
  balances: { referenceMonth: ReferenceMonth; endBalance: Cents }[];
  turns: BalanceTurns;
  aboveCeiling: boolean;
  oneStatement: boolean;
  /** Which statement, when there is more than one card. */
  cardName: string | null;
}

export interface OutlookEstimate {
  /** Whether there is any history to estimate the daily spending from. */
  hasPace: boolean;
  /** Paid from the daily balance and without a complete statement: their next purchases are not here. */
  cardsWithoutPace: string[];
  /** Paid from money outside the daily balance, such as the reserve: they never weigh on it. */
  cardsOutsideBalance: string[];
}

export interface CompleteOutlook {
  type: 'complete';
  steps: OutlookStep[];
  marks: OutlookMarks;
  turns: BalanceTurns;
  atCeiling: CeilingScenario | null;
  estimate: OutlookEstimate;
  /** Out of the projection; null without a reserve or without its balance. */
  reserve: Cents | null;
}

export type Outlook = CompleteOutlook | { type: 'incomplete'; missing: MissingData[]; questions: string[] };

function estimateOf(s: Snapshot, estimates: SpendingEstimates): OutlookEstimate {
  const cash = new Set(s.accounts.filter((a) => a.inCash).map((a) => a.id));
  const active = s.cards.filter((c) => !c.archived);
  const paidInCash = active.filter((c) => cash.has(c.paymentAccountId));
  return {
    hasPace: estimates.accountSpending.length > 0 || estimates.cardSpending.some((e) => paidInCash.some((c) => c.id === e.cardId)),
    cardsWithoutPace: paidInCash.filter((c) => estimates.cardsWithoutPace.includes(c.id)).map((c) => c.name),
    cardsOutsideBalance: active.filter((c) => !cash.has(c.paymentAccountId)).map((c) => c.name),
  };
}

/** What stops the projection. No card, or a first salary still to come, only stops the ceiling. */
function blocking(s: Snapshot, today: CivilDate, missing: readonly MissingData[]): MissingData[] {
  const months = Array.from({ length: OUTLOOK_MONTHS }, (_, i) => addMonths(referenceMonthOf(today), i));
  const possible: Record<MissingData, boolean> = {
    card: true,
    card_account: s.cards.every((c) => c.archived || s.accounts.some((a) => a.id === c.paymentAccountId)),
    income: s.incomes.some((i) => months.some((m) => (monthIncome(i, m, [])?.amount ?? 0) > 0)),
    balance: false,
  };
  return missing.filter((m) => !possible[m]);
}

/** Projeção screen: the balance at the end of each of the next 12 months. Every number comes from the core. */
export function getOutlook(s: Snapshot, today: CivilDate): Outlook {
  const estimates = paceEstimates(s, today, OUTLOOK_MONTHS);
  const statement = statementOutlook(s, today, estimates);
  const missing = statement.type === 'missing' ? blocking(s, today, statement.missing) : [];
  if (missing.length > 0) return { type: 'incomplete', missing, questions: [] };
  const outlook = statement.type === 'complete' ? statement : balanceOutlook(s, today, estimates);
  if (outlook.type === 'incomplete') return { type: 'incomplete', missing: [], questions: outlook.pendingItems.map((p) => p.description) };

  const { steps } = outlook;
  const alreadyNegative = (cashToday(s, today) ?? 0) < 0;
  const { knownReserve } = getReserve(s, today);
  return {
    type: 'complete',
    steps,
    marks: outlookMarks(steps),
    turns: balanceTurns(steps, alreadyNegative),
    atCeiling: statement.type === 'complete' ? ceilingScenario(s, statement, alreadyNegative) : null,
    estimate: estimateOf(s, estimates),
    reserve: knownReserve !== null && knownReserve > 0 ? knownReserve : null,
  };
}

/** Null when stopping at the ceiling changes nothing. */
function ceilingScenario(s: Snapshot, { steps, atCeiling, left, statements }: StatementOutlook, alreadyNegative: boolean): CeilingScenario | null {
  if (atCeiling.every((x, i) => x.endBalance === steps[i]?.endBalance)) return null;
  const [only] = statements.length === 1 ? statements : [];
  const several = s.cards.filter((c) => !c.archived).length > 1;
  return {
    balances: atCeiling.map(({ referenceMonth, endBalance }) => ({ referenceMonth, endBalance })),
    turns: balanceTurns(atCeiling, alreadyNegative), aboveCeiling: left < 0, oneStatement: only !== undefined,
    cardName: several ? (s.cards.find((c) => c.id === only?.cardId)?.name ?? null) : null,
  };
}
