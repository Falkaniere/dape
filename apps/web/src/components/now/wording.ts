import { add } from '@dape/core';
import type { ReferenceMonth } from '@dape/core';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { shortBrl } from '../money';
import { fullMonth } from '../months';

/** "fevereiro" */
export function monthName(month: ReferenceMonth): string {
  return fullMonth(month).toLowerCase();
}

/** One statement is "esta fatura"; the ones due together are "as faturas de fevereiro". */
export function statementNoun({ statements, closedStatements, referenceMonth }: StatementHighlight): { one: boolean; inIt: string; ofIt: string } {
  if (statements.length + closedStatements.length === 1) return { one: true, inIt: 'nesta fatura', ofIt: 'desta fatura' };
  return { one: false, inIt: `nas faturas de ${monthName(referenceMonth)}`, ofIt: `das faturas de ${monthName(referenceMonth)}` };
}

/** Part of the ceiling is an estimate; null when none is. */
export function ceilingEstimateInWords({ estimatedInCeiling: { previousBalance, otherOutflows } }: Pick<StatementHighlight, 'estimatedInCeiling'>): string | null {
  const estimated = add(previousBalance, otherOutflows);
  return estimated === 0 ? null : `Estimativa: o teto já desconta ${shortBrl(estimated)} de gastos fora do cartão.`;
}

/** Cards the pace leaves out; null when it has them all. */
export function withoutPaceInWords({ cardsWithoutPace }: Pick<StatementHighlight, 'cardsWithoutPace'>): string | null {
  return cardsWithoutPace.length === 0 ? null : `Sem histórico, ${cardsWithoutPace.join(' e ')} fica de fora.`;
}

/** Long amounts still fit the width of a phone; short ones grow on a computer. */
export function amountSize(text: string): string {
  if (text.length <= 6) return 'text-[64px] xl:text-[96px]';
  return text.length <= 8 ? 'text-[64px]' : 'text-[46px]';
}
