import { calculatedStatements, formatBrDate, formatBrl, nationalBankHolidays } from '@dape/core';
import type { Cents, CivilDate, Snapshot } from '@dape/core';
import type { UserClaims } from '../../ports/db-transaction-executor';
import { confirmProposal } from '../proposals/confirm-proposal';
import type { ConfirmationDependencies } from '../proposals/confirm-proposal';
import { createProposal } from '../proposals/create-proposal';
import type { ProposalDependencies } from '../proposals/create-proposal';
import type { ProposalData } from '../../validation/transaction-input';
import type { BatchReadDependencies } from './assign-payment-method';

export interface PayStatementDependencies extends BatchReadDependencies {
  proposals: ProposalDependencies;
  confirmation: ConfirmationDependencies;
}

/** The statement still owed for a card and month: its calculated total, leaving from the card's account. */
export function statementToPay(s: Snapshot, cardId: string, month: string): { statementId: string; accountId: string; total: Cents } | null {
  const card = s.cards.find((c) => c.id === cardId);
  const statement = calculatedStatements(s, nationalBankHolidays).find((f) => f.cardId === cardId && f.referenceMonth === month);
  const statementId = statement?.statementId ?? null;
  if (!card || !statement || statementId === null || statement.total <= 0) return null;
  const paid = s.transactions.some((l) => l.type === 'statement_payment' && l.statementId === statementId);
  return paid ? null : { statementId, accountId: card.paymentAccountId, total: statement.total };
}

export type PayResult = { type: 'paid' | 'scheduled' | 'nothing_to_pay' | 'invalid_date' | 'not_found' };

/**
 * "I already paid this statement" records the payment today, so it is not taken from the balance a second time.
 * "I will pay on `payOn`" records it on that day: an overdue statement would otherwise be left out of the projection.
 */
export async function payStatement(dep: PayStatementDependencies, claims: UserClaims, batchId: string, payOn: CivilDate | null = null): Promise<PayResult> {
  if (payOn !== null && payOn <= dep.proposals.clock.today()) return { type: 'invalid_date' };
  return dep.executor.withUserDbTransaction(
    claims,
    async (tx): Promise<PayResult> => {
      const lines = await dep.batches.batchProposals(tx, batchId);
      if (lines === null) return { type: 'not_found' };
      const read = lines
        .filter((l) => l.status === 'confirmed')
        .map((l) => l.data as ProposalData)
        .find((d) => d.paymentMethodType === 'card' && d.statementMonth !== null);
      if (!read?.paymentMethodId || read.statementMonth === null) return { type: 'nothing_to_pay' };
      const { snapshot } = await dep.snapshot.load(tx);
      const owed = statementToPay(snapshot, read.paymentMethodId, read.statementMonth);
      if (owed === null) return { type: 'nothing_to_pay' };

      const proposal = await createProposal(dep.proposals, tx, {
        type: 'statement_payment', amount_text: formatBrl(owed.total), description: 'Pagamento de fatura', date_text: payOn === null ? null : formatBrDate(payOn),
        payment_method_id: owed.accountId, destination_id: null, installments_text: null, interest_text: null, category: null,
        reversed_transaction_id: null, link_id: owed.statementId, nickname_counterpart: null,
      }, 'manual');
      const confirmed = await confirmProposal(dep.confirmation, tx, proposal.proposal_id, { confirmAnyway: true });
      if (confirmed.type !== 'confirmed') throw new Error(`Statement payment not recorded: ${confirmed.type}`);
      return { type: payOn === null ? 'paid' : 'scheduled' };
    },
    { write: true },
  );
}
