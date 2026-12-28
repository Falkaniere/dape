import { cents, civilDate, ppm, previewExpense } from '@dape/core';
import type { Cents, CivilDate, ExpensePreview, Snapshot, SpendingEstimates } from '@dape/core';
import type { ProposalData } from '../../validation/transaction-input';

export interface PreviewContext {
  snapshot: Snapshot;
  today: CivilDate;
  estimates: SpendingEstimates;
  ceilings: ReadonlyMap<string, Cents>;
}

/** What the card says before the user confirms. Null when it is not an expense, or when data is missing. */
export function buildProposalPreview(d: ProposalData, { snapshot, today, estimates, ceilings }: PreviewContext): ExpensePreview | null {
  if (d.type !== 'expense' || d.amount === null || d.date === null || d.paymentMethodId === null) return null;
  const known = [...snapshot.cards, ...snapshot.accounts].some((m) => m.id === d.paymentMethodId);
  if (!known) return null;
  const preview = previewExpense(snapshot, today, estimates, ceilings, {
    amount: cents(d.amount), nInstallments: d.installments, rate: d.interestPpm === null ? null : ppm(d.interestPpm), date: civilDate(d.date), counterpart: d.nicknameCounterpart,
    paymentMethod: d.paymentMethodType === 'card' ? { cardId: d.paymentMethodId } : { accountId: d.paymentMethodId },
  });
  // The payment of a bill is already in the ceiling as a bill, and it is not spending of a category.
  return d.linkType === 'bill' ? { ...preview, fits: null, overCeiling: [] } : preview;
}
