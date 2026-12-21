import type { UserClaims, DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { BatchesRepository } from '../../ports/batches-repository';
import type { Clock } from '../../ports/clock';
import { confirmProposal } from '../proposals/confirm-proposal';
import type { ConfirmationDependencies } from '../proposals/confirm-proposal';

export interface DecisionDependencies {
  executor: DbTransactionExecutor;
  batches: BatchesRepository;
  confirmation: ConfirmationDependencies;
  clock: Pick<Clock, 'now'>;
}

export type Decision = { mode: 'all' } | { mode: 'selected'; ids: readonly string[] } | { mode: 'discard' };

export type DecisionResult =
  | { type: 'decided'; confirmed: number; discarded: number; notConfirmed: { proposalId: string; reason: string }[] }
  | { type: 'not_found' };

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/**
 * "Confirmar todas" confirms the complete pending ones WITHOUT a duplicate suspicion (duplicates stay unchecked).
 * "Selecionadas" confirms exactly the chosen ones (choosing a duplicate is its explicit confirmation).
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

      let confirmed = 0;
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
      return { type: 'decided', confirmed, discarded: toDiscard.length, notConfirmed };
    },
    { write: true },
  );
}
