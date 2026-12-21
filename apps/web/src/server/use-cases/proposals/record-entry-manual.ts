import type { Tx } from '../../ports/executor-transactional';
import type { InputEntry } from '../../validation/input-entry';
import { confirmProposal } from './confirm-proposal';
import type { ConfirmationDependencies } from './confirm-proposal';
import { createProposal } from './create-proposal';
import type { OutputProposal } from './create-proposal';

export type ResultManual =
  | { type: 'created'; entryId: string; summary: string; effects: string[] }
  | { type: 'missing'; missing: OutputProposal['missing']; summary: string }
  | { type: 'duplicate'; suspicious: string[] }
  | { type: 'unavailable' };

/**
 * Manual form: uses the SAME input as the AI (`InputEntry`), creates the proposal and then confirms it.
 * Imports nothing from `ai/` (the manual route works without AI, and that is tested).
 */
export async function recordEntryManual(
  dep: ConfirmationDependencies,
  tx: Tx,
  input: InputEntry,
  options: { confirmAnyway: boolean },
): Promise<ResultManual> {
  const proposal = await createProposal({ repo: dep.proposals, snapshot: dep.snapshot, clock: dep.clock, ids: dep.ids }, tx, input, 'manual');
  if (proposal.status === 'data_needs') return { type: 'missing', missing: proposal.missing, summary: proposal.summary };
  const r = await confirmProposal(dep, tx, proposal.proposal_id, options);
  switch (r.type) {
    case 'confirmed':
    case 'already_confirmed':
      return { type: 'created', entryId: r.entryId, summary: proposal.summary, effects: proposal.effects };
    case 'duplicate':
      return { type: 'duplicate', suspicious: r.suspicious };
    default:
      return { type: 'unavailable' };
  }
}
