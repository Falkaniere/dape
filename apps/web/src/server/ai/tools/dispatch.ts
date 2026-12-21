import type { BatchContext, ProposalDependencies } from '../../use-cases/proposals/create-proposal';
import type { MapDependencies } from '../../use-cases/get-map';
import type { Tx } from '../../ports/executor-transactional';
import { queryMap } from './query-map';
import { TOOLS_NAMES } from './definitions';
import type { ToolName, ResultTool } from './definitions';
import { listAccounts } from './list-accounts';
import { proposeEntry } from './propose-entry';
import { simulatePurchase } from './simulate-purchase';

export interface ToolsDependencies {
  proposals: ProposalDependencies;
  map: MapDependencies;
}

function toolIsName(name: string): name is ToolName {
  return (TOOLS_NAMES as readonly string[]).includes(name);
}

/** Single entry point for the tools. An unknown name becomes an error with an instruction, never an exception. */
export async function dispatchTool(
  dep: ToolsDependencies,
  tx: Tx,
  name: string,
  input: unknown,
  context: BatchContext = {},
): Promise<ResultTool> {
  if (!toolIsName(name)) return { error: true, content: `Ferramenta desconhecida. Use apenas: ${TOOLS_NAMES.join(', ')}.` };
  switch (name) {
    case 'propose_entry':
      return proposeEntry(dep.proposals, tx, input, context);
    case 'query_map':
      return queryMap(dep.map, tx, input);
    case 'simulate_purchase':
      return simulatePurchase({ snapshot: dep.map.snapshot, preferences: dep.map.preferences, clock: dep.map.clock }, tx, input);
    case 'list_accounts':
      return listAccounts({ snapshot: dep.map.snapshot }, tx, input);
  }
}
