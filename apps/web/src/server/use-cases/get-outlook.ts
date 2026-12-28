import { OUTLOOK_MONTHS, balanceOutlook, outlookMarks, paceEstimates, statementOutlook } from '@dape/core';
import type { Cents, CivilDate, MissingData, OutlookMarks, OutlookStep, ReferenceMonth, Snapshot, SpendingEstimates } from '@dape/core';
import { getReserve } from './get-reserve';

/** The same months if the open statements stop at the ceiling or, when they are already above it, where they are. */
export interface CeilingScenario {
  balances: { referenceMonth: ReferenceMonth; endBalance: Cents }[];
  marks: OutlookMarks;
  aboveCeiling: boolean;
  oneStatement: boolean;
}

export interface OutlookEstimate {
  /** Closed statements behind the card estimate; 0 = there is none. */
  cycles: number;
  cardsWithoutPace: string[];
  outsideCard: boolean;
}

export interface CompleteOutlook {
  type: 'complete';
  steps: OutlookStep[];
  marks: OutlookMarks;
  atCeiling: CeilingScenario | null;
  estimate: OutlookEstimate;
  /** Out of the projection; null without a reserve or without its balance. */
  reserve: Cents | null;
}

export type Outlook = CompleteOutlook | { type: 'incomplete'; missing: MissingData[]; questions: string[] };

function estimateOf(s: Snapshot, estimates: SpendingEstimates): OutlookEstimate {
  return {
    cycles: estimates.cycles,
    cardsWithoutPace: estimates.cardsWithoutPace.map((id) => s.cards.find((c) => c.id === id)?.name ?? ''),
    outsideCard: estimates.accountSpending.some((e) => e.amount > 0),
  };
}

/** Projeção screen: the balance at the end of each of the next 12 months. Every number comes from the core. */
export function getOutlook(s: Snapshot, today: CivilDate): Outlook {
  const estimates = paceEstimates(s, today, OUTLOOK_MONTHS);
  const statement = statementOutlook(s, today, estimates);
  // Without a card, or before the first salary, there is no ceiling, but there is still a balance to project.
  const hasIncome = s.incomes.some((i) => i.end === null || i.end >= today);
  const missing = statement.type === 'missing' ? statement.missing.filter((m) => m !== 'card' && !(m === 'income' && hasIncome)) : [];
  if (missing.length > 0) return { type: 'incomplete', missing, questions: [] };
  const outlook = statement.type === 'complete' ? statement : balanceOutlook(s, today, estimates);
  if (outlook.type === 'incomplete') return { type: 'incomplete', missing: [], questions: outlook.pendingItems.map((p) => p.description) };

  const { steps } = outlook;
  const changes = statement.type === 'complete' && statement.atCeiling.some((x, i) => x.endBalance !== steps[i]?.endBalance);
  const { knownReserve } = getReserve(s, today);
  return {
    type: 'complete',
    steps,
    marks: outlookMarks(steps),
    atCeiling: !changes ? null : {
      balances: statement.atCeiling.map(({ referenceMonth, endBalance }) => ({ referenceMonth, endBalance })),
      marks: outlookMarks(statement.atCeiling), aboveCeiling: statement.left < 0, oneStatement: statement.statements.length === 1,
    },
    estimate: estimateOf(s, estimates),
    reserve: knownReserve !== null && knownReserve > 0 ? knownReserve : null,
  };
}
