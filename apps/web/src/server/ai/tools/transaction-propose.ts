import { createProposal } from '../../use-cases/proposals/create-proposal';
import type { BatchContext, ProposalDependencies } from '../../use-cases/proposals/create-proposal';
import type { Tx } from '../../ports/db-transaction-executor';
import { transactionInputSchema } from '../../validation/transaction-input';
import { inputError, resultOk } from './definitions';
import type { ToolResult } from './definitions';

/** Only proposes (writing requires the user's confirmation on the confirm route). The record owner comes from the transaction. */
export async function proposeTransaction(
  dep: ProposalDependencies,
  tx: Tx,
  rawInput: unknown,
  context: BatchContext = {},
): Promise<ToolResult> {
  const input = transactionInputSchema.safeParse(rawInput);
  if (!input.success) return inputError('propose_transaction');
  return resultOk(await createProposal(dep, tx, input.data, 'chat', context));
}
