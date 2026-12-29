import { detectDuplicates } from '@dape/core';
import type { CivilDate, Snapshot } from '@dape/core';
import type { ProposalData } from '../../validation/transaction-input';
import { duplicateAmount } from './statement-plan';

/** One transaction of the app; of a plan, one of its installments. */
export function suspicionKey(transactionId: string, d: Pick<ProposalData, 'documentInstallment'>): string {
  return `${transactionId}|${d.documentInstallment?.number ?? ''}`;
}

/**
 * The transaction a line may repeat, preferring one that no earlier line of the document took (`taken`, which is updated):
 * two equal lines and two equal transactions are two pairs.
 */
export function pairSuspicion(d: ProposalData, s: Snapshot, taken: Set<string>): string | null {
  const found = findSuspicions(d, s).map((x) => x.transactionId);
  const chosen = found.find((id) => !taken.has(suspicionKey(id, d))) ?? found[0] ?? null;
  if (chosen !== null) taken.add(suspicionKey(chosen, d));
  return chosen;
}

/** Existing transactions the proposal may repeat. Only spending and income with a payment method can be compared. */
export function findSuspicions(d: ProposalData, s: Snapshot): ReturnType<typeof detectDuplicates> {
  const comparable = (d.type === 'expense' || d.type === 'income') && d.totalAmount !== null && d.date !== null && d.paymentMethodId !== null
    && (d.installments === 1 || d.documentInstallment !== null);
  if (!comparable) return [];
  return detectDuplicates(
    {
      amount: duplicateAmount(d), date: d.date as CivilDate, accountId: d.paymentMethodType === 'account' ? d.paymentMethodId : null,
      cardId: d.paymentMethodType === 'card' ? d.paymentMethodId : null, source: d.source, externalId: null, installment: d.documentInstallment,
    },
    s.transactions,
    s.installments,
  );
}
