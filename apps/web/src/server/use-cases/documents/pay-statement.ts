import { formatBrDate, formatBrl, nationalBankHolidays, statementDepartures } from '@dape/core';
import type { Cents, CivilDate, ReferenceMonth, Snapshot } from '@dape/core';
import type { UserClaims } from '../../ports/db-transaction-executor';
import { confirmProposal } from '../proposals/confirm-proposal';
import type { ConfirmationDependencies } from '../proposals/confirm-proposal';
import { createProposal } from '../proposals/create-proposal';
import type { ProposalDependencies } from '../proposals/create-proposal';
import type { BatchProposal } from '../../ports/batches-repository';
import type { ProposalData } from '../../validation/transaction-input';
import type { BatchReadDependencies } from './assign-payment-method';

export interface PayStatementDependencies extends BatchReadDependencies {
  proposals: ProposalDependencies;
  confirmation: ConfirmationDependencies;
}

/** The card statement whose lines were recorded from a document; null when nothing was, or when it is something else. */
export function recordedStatement(lines: readonly BatchProposal[]): { cardId: string; month: ReferenceMonth } | null {
  const read = lines
    .filter((l) => l.status === 'confirmed')
    .map((l) => l.data as ProposalData)
    .find((d) => d.paymentMethodType === 'card' && d.statementMonth !== null);
  return !read?.paymentMethodId || read.statementMonth === null ? null : { cardId: read.paymentMethodId, month: read.statementMonth as ReferenceMonth };
}

/** What is still owed in the statement of a card and month, leaving from the card's account. */
export function statementToPay(s: Snapshot, cardId: string, month: string): { statementId: string; accountId: string; total: Cents; dueAt: CivilDate } | null {
  const card = s.cards.find((c) => c.id === cardId);
  const statement = s.statements.find((f) => f.cardId === cardId && f.referenceMonth === month);
  if (!card || !statement) return null;
  const leaves = statementDepartures(s, nationalBankHolidays)(cardId, statement.referenceMonth);
  return leaves !== null && leaves.owed > 0 ? { statementId: statement.id, accountId: card.paymentAccountId, total: leaves.owed, dueAt: leaves.dueAt } : null;
}

export type PayResult = { type: 'paid' | 'scheduled' | 'nothing_to_pay' | 'invalid_date' | 'not_found' };

/**
 * "I already paid this statement" records the payment today, so it is not taken from the balance a second time.
 * "I will pay on `payOn`" records it on that day, instead of the due date.
 * `due_date`: it was paid in its time. An older statement recorded today would leave a balance reported since then again.
 */
export async function payStatement(dep: PayStatementDependencies, claims: UserClaims, batchId: string, payOn: CivilDate | 'due_date' | null = null): Promise<PayResult> {
  if (payOn !== null && payOn !== 'due_date' && payOn <= dep.proposals.clock.today()) return { type: 'invalid_date' };
  return dep.executor.withUserDbTransaction(
    claims,
    async (tx): Promise<PayResult> => {
      const lines = await dep.batches.batchProposals(tx, batchId);
      if (lines === null) return { type: 'not_found' };
      const read = recordedStatement(lines);
      if (read === null) return { type: 'nothing_to_pay' };
      const { snapshot } = await dep.snapshot.load(tx);
      const owed = statementToPay(snapshot, read.cardId, read.month);
      if (owed === null) return { type: 'nothing_to_pay' };

      const today = dep.proposals.clock.today();
      const paidOn = payOn === 'due_date' ? (owed.dueAt < today ? owed.dueAt : today) : payOn;
      const proposal = await createProposal(dep.proposals, tx, {
        type: 'statement_payment', amount_text: formatBrl(owed.total), description: 'Pagamento de fatura', date_text: paidOn === null ? null : formatBrDate(paidOn),
        payment_method_id: owed.accountId, destination_id: null, installments_text: null, interest_text: null, category: null,
        reversed_transaction_id: null, link_id: owed.statementId, nickname_counterpart: null,
      }, 'manual');
      const confirmed = await confirmProposal(dep.confirmation, tx, proposal.proposal_id, { confirmAnyway: true });
      if (confirmed.type !== 'confirmed') throw new Error(`Statement payment not recorded: ${confirmed.type}`);
      return { type: payOn === null || payOn === 'due_date' ? 'paid' : 'scheduled' };
    },
    { write: true },
  );
}
