import type { BatchContext, ProposalDependencies } from '../../use-cases/proposals/create-proposal';
import type { MapDependencies } from '../../use-cases/get-map';
import type { Tx } from '../../ports/db-transaction-executor';
import { queryMap } from './query-map';
import { TOOL_NAMES } from './definitions';
import type { ToolName, ToolResult } from './definitions';
import { listAccounts } from './list-accounts';
import { proposeTransaction } from './transaction-propose';
import { simulatePurchase } from './simulate-purchase';

export interface ToolsDependencies {
  proposals: ProposalDependencies;
  map: MapDependencies;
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
    case 'query_map':
      return queryMap(dep.map, tx, input);
    case 'simulate_purchase':
      return simulatePurchase({ snapshot: dep.map.snapshot, preferences: dep.map.preferences, clock: dep.map.clock }, tx, input);
    case 'list_accounts':
      return listAccounts({ snapshot: dep.map.snapshot }, tx, input);
  }
}
