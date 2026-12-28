import type { ReferenceMonth } from '@dape/core';
import type { StatementHighlight } from '@/server/use-cases/get-now';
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

/** Long amounts still fit the width of a phone. */
export function amountSize(text: string): string {
  return text.length <= 8 ? 'text-[68px]' : 'text-[46px]';
}
