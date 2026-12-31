import type { BatchContext, ProposalDependencies } from '../../use-cases/proposals/create-proposal';
import type { Tx } from '../../ports/db-transaction-executor';
import { queryNumbers } from './query-numbers';
import type { NumbersDependencies } from './query-numbers';
import { TOOL_NAMES } from './definitions';
import type { ToolName, ToolResult } from './definitions';
import { listAccounts } from './list-accounts';
import { proposeTransaction } from './transaction-propose';
import { simulatePurchase } from './simulate-purchase';

export interface ToolsDependencies {
  proposals: ProposalDependencies;
  numbers: NumbersDependencies;
}

function isToolName(name: string): name is ToolName {
  return (TOOL_NAMES as readonly string[]).includes(name);
}

/** Single entry point of the tools. An unknown name becomes an error with an instruction, never an exception. */
export async function dispatchTool(
  dep: ToolsDependencies,
  tx: Tx,
  name: string,
  input: unknown,
  context: BatchContext = {},
): Promise<ToolResult> {
  if (!isToolName(name)) return { error: true, content: `Ferramenta desconhecida. Use apenas: ${TOOL_NAMES.join(', ')}.` };
  switch (name) {
    case 'propose_transaction':
      return proposeTransaction(dep.proposals, tx, input, context);
    case 'query_numbers':
      return queryNumbers(dep.numbers, tx, input);
    case 'simulate_purchase':
      return simulatePurchase({ snapshot: dep.numbers.snapshot, clock: dep.numbers.clock }, tx, input);
    case 'list_accounts':
      return listAccounts({ snapshot: dep.numbers.snapshot, clock: dep.numbers.clock }, tx, input);
    case 'decline_off_topic':
      return { content: 'The app already tells the user that this part is out of scope: do not mention it. If the message also had a part in scope, answer that part now, in full.', error: false, declined: true };
  }
}
