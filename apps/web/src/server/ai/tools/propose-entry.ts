import { createProposal } from '../../use-cases/proposals/create-proposal';
import type { BatchContext, ProposalDependencies } from '../../use-cases/proposals/create-proposal';
import type { Tx } from '../../ports/executor-transactional';
import { schemaInputEntry } from '../../validation/input-entry';
import { inputError, resultOk } from './definitions';
import type { ResultTool } from './definitions';

/** Only proposes (writing requires the user's confirmation on the confirm route). The record's owner comes from the transaction. */
export async function proposeEntry(
  dep: ProposalDependencies,
  tx: Tx,
  inputRaw: unknown,
  context: BatchContext = {},
): Promise<ResultTool> {
  const input = schemaInputEntry.safeParse(inputRaw);
  if (!input.success) return inputError('propose_entry');
  return resultOk(await createProposal(dep, tx, input.data, 'chat', context));
}
