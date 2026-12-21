import type { BatchesRepository } from '../../ports/batches-repository';
import type { DbTransactionExecutor, UserClaims } from '../../ports/db-transaction-executor';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import type { ProposalData } from '../../validation/transaction-input';
import { describeProposal } from './batch-items';
import type { ItemBatch } from './process-document';

export interface BatchReadDependencies {
  executor: DbTransactionExecutor;
  batches: BatchesRepository;
  snapshot: ReaderSnapshot;
}

export type AssignResult = { type: 'batch'; batchId: string; items: ItemBatch[] } | { type: 'not_found' };

/** The line now belongs to the card; an installment line becomes the whole purchase. */
function onCard(data: ProposalData, cardId: string): ProposalData {
  const base: ProposalData = { ...data, paymentMethodId: cardId, paymentMethodType: 'card' };
  const plan = data.documentInstallment;
  if (plan === null || plan.total > 120 || data.amount === null || data.installments > 1) return base;
  const total = data.amount * plan.total;
  return { ...base, installments: plan.total, amount: total, totalAmount: total };
}

/** Puts the expenses that were read without a payment method on a card of the user (the one just registered). */
export async function assignCard(dep: BatchReadDependencies, claims: UserClaims, batchId: string, cardId: string): Promise<AssignResult> {
  return dep.executor.withUserDbTransaction(
    claims,
    async (tx): Promise<AssignResult> => {
      const lines = await dep.batches.batchProposals(tx, batchId);
      const { snapshot } = await dep.snapshot.load(tx);
      if (lines === null || !snapshot.cards.some((c) => c.id === cardId)) return { type: 'not_found' };

      const items: ItemBatch[] = [];
      for (const line of lines.filter((l) => l.status === 'pending')) {
        const data = line.data as ProposalData;
        if (data.type !== 'expense' || data.paymentMethodId !== null) {
          items.push(describeProposal(line));
          continue;
        }
        const next = onCard(data, cardId);
        const missingFields = line.missingFields.filter((f) => f !== 'paymentMethod');
        await dep.batches.updateProposal(tx, line.id, next, missingFields);
        items.push(describeProposal({ ...line, data: next, missingFields }));
      }
      return { type: 'batch', batchId, items };
    },
    { write: true },
  );
}
