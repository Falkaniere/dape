import type { Cents, ReferenceMonth, Snapshot } from '@dape/core';
import type { UserClaims, DbTransactionExecutor, Tx } from '../../ports/db-transaction-executor';
import type { BatchProposal, BatchesRepository } from '../../ports/batches-repository';
import type { DiscrepanciesRepository } from '../../ports/discrepancies-repository';
import type { Clock } from '../../ports/clock';
import { confirmProposal } from '../proposals/confirm-proposal';
import type { ConfirmationDependencies } from '../proposals/confirm-proposal';
import type { RegistryAnswer } from '../proposals/registry-question';
import { pairSuspicion } from '../proposals/find-suspicions';
import type { ProposalData } from '../../validation/transaction-input';
import { checkBatch, describeBatch } from './batch-items';
import type { ItemBatch } from './batch-items';
import { answersToReview, offerRegistry } from './batch-registry';
import type { RegistryAnswers } from './batch-registry';

export interface DecisionDependencies {
  executor: DbTransactionExecutor;
  batches: BatchesRepository;
  discrepancies: Pick<DiscrepanciesRepository, 'insert'>;
  confirmation: ConfirmationDependencies;
  clock: Pick<Clock, 'now'>;
}

/**
 * `acknowledgedDuplicates`: chosen lines whose duplicate warning was on the screen. A stored suspicion alone does not prove it was seen
 * (the answer may have been lost). Absent only in pages opened before it existed: then the stored suspicions count as seen.
 * `thirdParties`: nickname of who the chosen line belongs to, for the ones that are not the user's.
 * `categories`: the ones the user changed on the review.
 * `registryAnswers`: whether each line is something registered. Absent only in pages opened before the question existed: recorded apart.
 */
export type Decision =
  | { mode: 'all' }
  | { mode: 'selected'; ids: readonly string[]; acknowledgedDuplicates?: readonly string[] | undefined; registryAnswers?: RegistryAnswers | undefined; thirdParties?: ReadonlyMap<string, string> | undefined; categories?: ReadonlyMap<string, string> | undefined }
  | { mode: 'discard' };

export type DecisionResult =
  /**
   * `confirmed` and `discarded` count the whole batch, so repeating a decision gives the same answer.
   * `discrepancy`: what the document total has and the recorded lines do not explain, now kept as pending.
   */
  | { type: 'decided'; confirmed: number; discarded: number; notConfirmed: { proposalId: string; reason: string }[]; discrepancy: Cents | null }
  /** Chosen lines were recorded elsewhere after the review opened: nothing was decided, and the lines go back with the warning. */
  | { type: 'new_duplicates'; items: ItemBatch[] }
  /** A chosen line may be something registered and the answer is missing or no longer fits: nothing was decided. */
  | { type: 'registry_questions'; items: ItemBatch[] }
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
  const taken = new Set<string>();
  for (const p of complete) {
    const duplicateOf = pairSuspicion(p.data as ProposalData, snapshot, taken);
    if (duplicateOf === null) continue;
    if (!p.hasDuplicateSuspicion) await dep.batches.updateProposal(tx, p.id, p.data, p.missingFields, duplicateOf);
    flagged.add(p.id);
  }
  return flagged;
}

/** The complete lines with no possible duplicate and nothing to ask: what "Confirmar todas" takes. */
async function withoutDoubts(pending: readonly BatchProposal[], loadSnapshot: () => Promise<Snapshot>): Promise<string[]> {
  const clean = describeBatch(pending).filter((i) => i.checkedByDefault).map((i) => i.proposalId);
  if (clean.length === 0) return [];
  const offers = offerRegistry(pending, await loadSnapshot());
  return clean.filter((id) => !offers.has(id));
}

/** Nothing recorded, or no total in the document: there is nothing to check against. */
async function keepDiscrepancy(
  dep: DecisionDependencies, tx: Tx, batchId: string, proposals: readonly BatchProposal[], recorded: ReadonlySet<string>,
): Promise<Cents | null> {
  const details = await dep.batches.details(tx, batchId);
  if (details === null) return null;
  const { difference } = checkBatch(details, proposals, recorded);
  if (difference === null || difference === 0) return null;
  const onStatement = proposals.map((p) => p.data as ProposalData).find((d) => d.paymentMethodType === 'card');
  await dep.discrepancies.insert(tx, {
    id: dep.confirmation.ids(), batchId, cardId: onStatement?.paymentMethodId ?? null, referenceMonth: (onStatement?.statementMonth ?? null) as ReferenceMonth | null, amount: difference,
  });
  return difference;
}

/**
 * The difference from the document total is measured here, never taken from the screen, and no line changes because of it.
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
      const loadSnapshot = async (): Promise<Snapshot> => (await dep.confirmation.snapshot.load(tx)).snapshot;
      const chosen = new Set(decision.mode === 'discard' ? [] : decision.mode === 'selected' ? decision.ids : await withoutDoubts(pending, loadSnapshot));

      if (decision.mode === 'selected') {
        const acknowledged = decision.acknowledgedDuplicates && new Set(decision.acknowledgedDuplicates);
        const warned = (p: BatchProposal) => acknowledged?.has(p.id) ?? p.hasDuplicateSuspicion;
        const toRecord = pending.filter((p) => chosen.has(p.id));
        const flagged = await flagNewDuplicates(dep, tx, toRecord.filter((p) => !warned(p)));
        if (flagged.size > 0) {
          const again = ((await dep.batches.batchProposals(tx, batchId)) ?? []).filter((p) => p.status === 'pending')
            .map((p) => ({ ...p, hasDuplicateSuspicion: p.hasDuplicateSuspicion || flagged.has(p.id) }));
          return { type: 'new_duplicates', items: describeBatch(again, offerRegistry(again, await loadSnapshot(), { ...(decision.registryAnswers && { answers: decision.registryAnswers }), chosen })) };
        }
        if (decision.registryAnswers !== undefined && toRecord.length > 0) {
          const snapshot = await loadSnapshot();
          if (answersToReview(toRecord, snapshot, decision.registryAnswers)) return { type: 'registry_questions', items: describeBatch(pending, offerRegistry(pending, snapshot, { answers: decision.registryAnswers, chosen })) };
        }
      }
      const answerOf = (id: string): RegistryAnswer => (decision.mode === 'selected' ? decision.registryAnswers?.get(id) : undefined) ?? 'apart';

      const recorded = new Set(proposals.filter((p) => p.status === 'confirmed').map((p) => p.id));
      const notConfirmed: { proposalId: string; reason: string }[] = [];
      for (const p of pending.filter((x) => chosen.has(x.id))) {
        const r = await confirmProposal(dep.confirmation, tx, p.id, {
          confirmAnyway: decision.mode === 'selected', registry: answerOf(p.id), counterpart: decision.mode === 'selected' ? decision.thirdParties?.get(p.id) : undefined,
          category: decision.mode === 'selected' ? decision.categories?.get(p.id) : undefined,
        });
        if (r.type === 'confirmed' || r.type === 'already_confirmed') recorded.add(p.id);
        else notConfirmed.push({ proposalId: p.id, reason: r.type });
      }
      const toDiscard = pending.filter((p) => !chosen.has(p.id)).map((p) => p.id);
      await dep.batches.discard(tx, toDiscard);
      const now = dep.clock.now();
      await dep.batches.decide(tx, batchId, now, new Date(now.getTime() + TWENTY_FOUR_HOURS_MS));
      const discrepancy = recorded.size === 0 ? null : await keepDiscrepancy(dep, tx, batchId, proposals, recorded);
      return { type: 'decided', confirmed: recorded.size, discarded: proposals.filter((p) => p.status === 'discarded').length + toDiscard.length, notConfirmed, discrepancy };
    },
    { write: true },
  );
}
