import type { ReferenceMonth, RegistryMatch } from '@dape/core';
import type { Tx } from '../../ports/db-transaction-executor';
import type { ManualTransactionInput } from '../../validation/transaction-input';
import { confirmProposal } from './confirm-proposal';
import type { ConfirmationDependencies } from './confirm-proposal';
import { createProposal } from './create-proposal';
import type { ProposalOutput } from './create-proposal';
import { linkedInWords } from './registry-question';
import type { RegistryAnswer } from './registry-question';

export type ManualResult =
  | { type: 'created'; transactionId: string; summary: string; effects: string[] }
  | { type: 'missing'; missing: ProposalOutput['missing']; summary: string }
  | { type: 'duplicate'; suspicions: string[] }
  | { type: 'registered'; matches: RegistryMatch[] }
  | { type: 'unavailable' };

/**
 * Manual form: uses the SAME input as the AI (`TransactionInput`), creates the proposal and then confirms it.
 * Imports nothing from `ai/` (the manual route works without AI, and this is tested).
 */
export async function recordManualTransaction(
  dep: ConfirmationDependencies,
  tx: Tx,
  input: ManualTransactionInput,
  options: { confirmAnyway: boolean; statementMonth?: ReferenceMonth | null; linkMonth?: ReferenceMonth; registry?: RegistryAnswer | undefined },
): Promise<ManualResult> {
  const proposal = await createProposal({ repo: dep.proposals, snapshot: dep.snapshot, clock: dep.clock, ids: dep.ids }, tx, input, 'manual', { statementMonth: options.statementMonth ?? null });
  if (proposal.status === 'needs_data') return { type: 'missing', missing: proposal.missing, summary: proposal.summary };
  const r = await confirmProposal(dep, tx, proposal.proposal_id, options);
  switch (r.type) {
    case 'confirmed':
      return { type: 'created', transactionId: r.transactionId, summary: proposal.summary, effects: r.linked === undefined ? proposal.effects : [...proposal.effects, linkedInWords(r.linked)] };
    case 'already_confirmed':
      return { type: 'created', transactionId: r.transactionId, summary: proposal.summary, effects: proposal.effects };
    case 'duplicate':
      return { type: 'duplicate', suspicions: r.suspicions };
    case 'registered':
      return { type: 'registered', matches: r.matches };
    default:
      return { type: 'unavailable' };
  }
}
