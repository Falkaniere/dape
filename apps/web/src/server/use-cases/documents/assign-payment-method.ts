import type { Snapshot } from '@dape/core';
import type { BatchesRepository } from '../../ports/batches-repository';
import type { DbTransactionExecutor, UserClaims } from '../../ports/db-transaction-executor';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import type { ProposalData } from '../../validation/transaction-input';
import { findSuspicions } from '../proposals/find-suspicions';
import { installmentsLeft } from '../proposals/statement-plan';
import { describeProposal } from './batch-items';
import type { ItemBatch } from './process-document';

export interface BatchReadDependencies {
  executor: DbTransactionExecutor;
  batches: BatchesRepository;
  snapshot: ReaderSnapshot;
}

export type BatchItemsResult = { type: 'batch'; batchId: string; items: ItemBatch[] } | { type: 'not_found' };

interface PaymentMethod {
  id: string;
  type: 'account' | 'card';
}

/** Only among the user's own records: a foreign id and a nonexistent one give the same answer. */
function methodOf(snapshot: Snapshot, id: string): PaymentMethod | null {
  if (snapshot.cards.some((c) => c.id === id)) return { id, type: 'card' };
  if (snapshot.accounts.some((a) => a.id === id)) return { id, type: 'account' };
  return null;
}

function accepts(method: PaymentMethod, data: ProposalData): boolean {
  if (data.paymentMethodId !== null) return false;
  return data.type === 'expense' || (data.type === 'income' && method.type === 'account');
}

/** The line now belongs to the payment method; on a card, an installment line becomes the whole purchase. */
function onMethod(data: ProposalData, method: PaymentMethod): ProposalData {
  const base: ProposalData = { ...data, paymentMethodId: method.id, paymentMethodType: method.type };
  if (method.type === 'account') return { ...base, statementMonth: null };
  const plan = data.documentInstallment;
  if (plan === null || plan.total > 120 || data.amount === null || data.installments > 1) return base;
  const total = data.amount * installmentsLeft(plan);
  return { ...base, installments: plan.total, amount: total, totalAmount: total };
}

/** Puts the lines that were read without a payment method on an account or card of the user. */
export async function assignPaymentMethod(dep: BatchReadDependencies, claims: UserClaims, batchId: string, methodId: string): Promise<BatchItemsResult> {
  return dep.executor.withUserDbTransaction(
    claims,
    async (tx): Promise<BatchItemsResult> => {
      const lines = await dep.batches.batchProposals(tx, batchId);
      const { snapshot } = await dep.snapshot.load(tx);
      const method = methodOf(snapshot, methodId);
      if (lines === null || method === null) return { type: 'not_found' };

      const items: ItemBatch[] = [];
      for (const line of lines.filter((l) => l.status === 'pending')) {
        const data = line.data as ProposalData;
        if (!accepts(method, data)) {
          items.push(describeProposal(line));
          continue;
        }
        const next = onMethod(data, method);
        const missingFields = line.missingFields.filter((f) => f !== 'paymentMethod');
        const duplicateOf = findSuspicions(next, snapshot)[0]?.transactionId ?? null;
        await dep.batches.updateProposal(tx, line.id, next, missingFields, duplicateOf);
        items.push(describeProposal({ ...line, data: next, missingFields, hasDuplicateSuspicion: duplicateOf !== null }));
      }
      return { type: 'batch', batchId, items };
    },
    { write: true },
  );
}
