import { detectDuplicates } from '@dape/core';
import type { CivilDate, Snapshot } from '@dape/core';
import type { ProposalData } from '../../validation/transaction-input';
import { duplicateAmount } from './statement-plan';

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
