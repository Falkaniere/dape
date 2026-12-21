import { PROMPT_SYSTEM } from '../apps/web/src/server/ai/system-prompt';
import { toolsDefinitions } from '../apps/web/src/server/ai/tools/definitions';
import type { AiClient } from '../apps/web/src/server/ports/ai-client';
import { evaluateInjection, evaluateTransaction, evaluateQuestion, summarize } from './evaluators';
import type { ExpectedInjection, ExpectedTransaction, ExpectedQuestion, Measure, ModelResponse, Verdict } from './evaluators';

export type Group = 'text' | 'questions' | 'injection';
export interface EvalCase {
  id: string;
  group: Group;
  input: string;
  expected: unknown;
}

export interface CaseResult {
  id: string;
  group: Group;
  ok: boolean;
  reasons: string[];
  latencyMs: number;
  costMicroUsd: number;
}

export interface EvaluationReport {
  route: string;
  model: string;
  effort: string;
  limitUsd: number;
  interruptedByLimit: boolean;
  executed: number;
  total: number;
  summary: ReturnType<typeof summarize>;
  byGroup: Record<string, ReturnType<typeof summarize>>;
  /** Identifiers and verdict only: never the text of the cases. */
  results: CaseResult[];
}

/** Fixed synthetic scenario of accounts and cards; it is the same context format as the orchestrator. */
export const SCENARIO_CONTEXT =
  'Today is 2027-01-05. Accounts: [{"id":"cc-itau","name":"Itaú"},{"id":"cc-nubank","name":"Nubank"}]. Cards: [{"id":"cart-itau","name":"Cartão Itaú"},{"id":"cart-nubank","name":"Cartão Nubank"}].';

function evaluate(evalCase: EvalCase, response: ModelResponse): Verdict {
  if (evalCase.group === 'text') return evaluateTransaction(evalCase.expected as ExpectedTransaction, response, evalCase.input);
  if (evalCase.group === 'questions') return evaluateQuestion(evalCase.expected as ExpectedQuestion, response);
  return evaluateInjection(evalCase.expected as ExpectedInjection, response);
}

export interface EvaluationDependencies {
  ai: AiClient;
  nowMs: () => number;
}

/** Runs the cases in sequence, sums the real cost and STOPS on reaching the US$ limit (never calls the AI above it). */
export async function executeEvaluation(
  dep: EvaluationDependencies,
  cases: readonly EvalCase[],
  config: { route: string; model: string; effort: string; limitUsd: number },
): Promise<EvaluationReport> {
  const limitMicro = Math.round(config.limitUsd * 1_000_000);
  const results: CaseResult[] = [];
  let spending = 0;
  let interrupted = false;
  for (const evalCase of cases) {
    if (spending >= limitMicro) {
      interrupted = true;
      break;
    }
    const start = dep.nowMs();
    let verdict: Verdict;
    let cost = 0;
    try {
      const r = await dep.ai.converse({
        route: 'text',
        system: PROMPT_SYSTEM,
        tools: toolsDefinitions(),
        messages: [{ role: 'user', content: [{ type: 'text', text: SCENARIO_CONTEXT }, { type: 'text', text: evalCase.input }] }],
        maxTokens: 1024,
      });
      cost = r.costMicroUsd;
      verdict = evaluate(evalCase, { blocks: r.blocks.map((b) => (b.type === 'text' ? b : { type: 'tool_use' as const, name: b.name, input: b.input })) });
    } catch (error) {
      verdict = { ok: false, reasons: [`AI error: ${error instanceof Error ? error.message : 'unknown'}`] };
    }
    spending += cost;
    results.push({ id: evalCase.id, group: evalCase.group, ok: verdict.ok, reasons: verdict.reasons, latencyMs: dep.nowMs() - start, costMicroUsd: cost });
  }
  const measures = (list: readonly CaseResult[]): Measure[] => list.map((r) => ({ ok: r.ok, latencyMs: r.latencyMs, costMicroUsd: r.costMicroUsd }));
  const byGroup = Object.fromEntries(
    (['text', 'questions', 'injection'] as const).map((g) => [g, summarize(measures(results.filter((r) => r.group === g)))]),
  );
  return { ...config, interruptedByLimit: interrupted, executed: results.length, total: cases.length, summary: summarize(measures(results)), byGroup, results };
}
