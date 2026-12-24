import type { UserClaims, DbTransactionExecutor, Tx } from '../../ports/db-transaction-executor';
import type { BatchProposal, BatchesRepository } from '../../ports/batches-repository';
import type { Clock } from '../../ports/clock';
import { confirmProposal } from '../proposals/confirm-proposal';
import type { ConfirmationDependencies } from '../proposals/confirm-proposal';
import { findSuspicions } from '../proposals/find-suspicions';
import type { ProposalData } from '../../validation/transaction-input';
import { describeProposal } from './batch-items';
import type { ItemBatch } from './process-document';

export interface DecisionDependencies {
  executor: DbTransactionExecutor;
  batches: BatchesRepository;
  confirmation: ConfirmationDependencies;
  clock: Pick<Clock, 'now'>;
}

/**
 * `acknowledgedDuplicates`: chosen lines whose duplicate warning was on the screen. A stored suspicion alone does not prove it was seen
 * (the answer may have been lost). Absent only in pages opened before it existed: then the stored suspicions count as seen.
 */
export type Decision = { mode: 'all' } | { mode: 'selected'; ids: readonly string[]; acknowledgedDuplicates?: readonly string[] | undefined } | { mode: 'discard' };

export type DecisionResult =
  /** `confirmed` and `discarded` count the whole batch, so repeating a decision gives the same answer. */
  | { type: 'decided'; confirmed: number; discarded: number; notConfirmed: { proposalId: string; reason: string }[] }
  /** Chosen lines were recorded elsewhere after the review opened: nothing was decided, and the lines go back with the warning. */
  | { type: 'new_duplicates'; items: ItemBatch[] }
  | { type: 'not_found' };

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/**
 * Duplicates among the lines the user chose without seeing a warning. All of them are compared with what existed BEFORE
 * this decision, so two equal purchases of the same document do not block each other.
 */
async function flagNewDuplicates(dep: DecisionDependencies, tx: Tx, unwarned: readonly BatchProposal[]): Promise<ReadonlySet<string>> {
  const complete = unwarned.filter((p) => p.missingFields.length === 0);
  const flagged = new Set<string>();
  if (complete.length === 0) return flagged;
  const { snapshot } = await dep.confirmation.snapshot.load(tx);
  for (const p of complete) {
    const duplicateOf = findSuspicions(p.data as ProposalData, snapshot)[0]?.transactionId;
    if (duplicateOf === undefined) continue;
    if (!p.hasDuplicateSuspicion) await dep.batches.updateProposal(tx, p.id, p.data, p.missingFields, duplicateOf);
    flagged.add(p.id);
  }
  return flagged;
}

/**
 * "Confirmar todas" confirms the complete pending ones WITHOUT a duplicate suspicion (duplicates stay unchecked).
 * "Selecionadas" confirms exactly the chosen ones (choosing a line flagged as a duplicate is its explicit confirmation).
 * A chosen line that became a duplicate without the user knowing stops the decision, so it can be reviewed.
 * What is left is discarded and the document file is scheduled for deletion in 24 h.
 */
export async function decideBatch(dep: DecisionDependencies, claims: UserClaims, batchId: string, decision: Decision): Promise<DecisionResult> {
  return dep.executor.withUserDbTransaction(
    claims,
    async (tx): Promise<DecisionResult> => {
      const proposals = await dep.batches.batchProposals(tx, batchId);
      if (proposals === null) return { type: 'not_found' };
      const pending = proposals.filter((p) => p.status === 'pending');
      const chosen = new Set(
        decision.mode === 'discard'
          ? []
          : decision.mode === 'selected'
            ? decision.ids
            : pending.filter((p) => p.missingFields.length === 0 && !p.hasDuplicateSuspicion).map((p) => p.id),
      );

      if (decision.mode === 'selected') {
        const acknowledged = decision.acknowledgedDuplicates && new Set(decision.acknowledgedDuplicates);
        const warned = (p: BatchProposal) => acknowledged?.has(p.id) ?? p.hasDuplicateSuspicion;
        const flagged = await flagNewDuplicates(dep, tx, pending.filter((p) => chosen.has(p.id) && !warned(p)));
        if (flagged.size > 0) {
          return { type: 'new_duplicates', items: pending.map((p) => describeProposal({ ...p, hasDuplicateSuspicion: p.hasDuplicateSuspicion || flagged.has(p.id) })) };
        }
      }

      let confirmed = proposals.filter((p) => p.status === 'confirmed').length;
      const notConfirmed: { proposalId: string; reason: string }[] = [];
      for (const p of pending.filter((x) => chosen.has(x.id))) {
        const r = await confirmProposal(dep.confirmation, tx, p.id, { confirmAnyway: decision.mode === 'selected' });
        if (r.type === 'confirmed' || r.type === 'already_confirmed') confirmed++;
        else notConfirmed.push({ proposalId: p.id, reason: r.type });
      }
      const toDiscard = pending.filter((p) => !chosen.has(p.id)).map((p) => p.id);
      await dep.batches.discard(tx, toDiscard);
      const now = dep.clock.now();
      await dep.batches.decide(tx, batchId, now, new Date(now.getTime() + TWENTY_FOUR_HOURS_MS));
      return { type: 'decided', confirmed, discarded: proposals.filter((p) => p.status === 'discarded').length + toDiscard.length, notConfirmed };
    },
    { write: true },
  );
}
