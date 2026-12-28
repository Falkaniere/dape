import type { UserClaims, DbTransactionExecutor, Tx } from '../ports/db-transaction-executor';
import { AiError } from '../ports/ai-client';
import type { AiInputBlock, AiClient, AiMessage, AiResponse } from '../ports/ai-client';
import type { ConversationsRepository } from '../ports/conversations-repository';
import { settleUsage, reserveUsage } from '../use-cases/ai/usage-control';
import type { UsageDependencies } from '../use-cases/ai/usage-control';
import { toolsDefinitions } from './tools/definitions';
import { dispatchTool } from './tools/dispatch';
import type { ToolsDependencies } from './tools/dispatch';
import type { PurchaseSimulation } from '@/components/chat/purchase-wording';
import { purchaseText } from '@/components/chat/purchase-wording';
import { PROMPT_SYSTEM } from './system-prompt';
import { TEMPLATES, templateForNumberWithoutSource } from './templates';
import type { KeyTemplate } from './templates';
import { verifyNumbers } from './numbers-verifier';

export const MAX_TOOL_ITERATIONS = 4;
export const MAX_CONTEXT_MESSAGES = 10;
/** Reservation of the monthly limit before each turn (micro-US$): covers the worst case of 4 iterations on Haiku. */
export const TURN_MAX_COST_MICROUSD = 20_000;

export interface ChatDependencies {
  executor: DbTransactionExecutor;
  ai: AiClient;
  conversations: ConversationsRepository;
  usage: UsageDependencies;
  tools: ToolsDependencies;
  ids: () => string;
}

export type ChatResponse =
  | { type: 'response'; userMessageId: string; messageId: string; text: string; proposalIds: string[]; simulations: PurchaseSimulation[] }
  /** Falha de IA (timeout, 5xx, recusa, limite, sem aceite): o app mostra o formulário manual com o texto original. */
  | { type: 'failure'; reason: KeyTemplate; text: string; form: { description: string } };

function failureOf(reason: KeyTemplate, originalText: string): ChatResponse {
  return { type: 'failure', reason, text: TEMPLATES[reason], form: { description: originalText } };
}

function errorReason(error: unknown): KeyTemplate {
  if (error instanceof AiError) return error.code === 'refusal' ? 'refusal' : error.code === 'timeout' ? 'timeout' : 'ai_unavailable';
  return 'ai_unavailable';
}

function proposalOf(content: string): string | null {
  try {
    const id = (JSON.parse(content) as { proposal_id?: unknown }).proposal_id;
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

/**
 * One chat turn. The AI never sees balances or the record owner; it only proposes (confirmation is another route).
 * No transaction stays open during the AI calls: each step opens its own.
 */
export async function converse(dep: ChatDependencies, claims: UserClaims, userText: string): Promise<ChatResponse> {
  const run = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => dep.executor.withUserDbTransaction(claims, fn, { write: true });

  // 1) gate (consent + limit), user message and context
  const start = await run(async (tx) => {
    const reserve = await reserveUsage(dep.usage, tx, TURN_MAX_COST_MICROUSD);
    if (!reserve.ok) return { refusal: reserve.reason };
    const conversationId = await dep.conversations.currentConversation(tx, dep.ids());
    const history = await dep.conversations.last(tx, conversationId, MAX_CONTEXT_MESSAGES);
    const messageId = dep.ids();
    await dep.conversations.add(tx, { id: messageId, conversationId, role: 'user', text: userText });
    const { snapshot } = await dep.tools.numbers.snapshot.load(tx);
    return {
      conversationId, messageId, history,
      today: dep.usage.clock.today(),
      accounts: snapshot.accounts.map((c) => ({ id: c.id, name: c.name })),
      cards: snapshot.cards.map((c) => ({ id: c.id, name: c.name })),
    };
  });
  if ('refusal' in start) return failureOf(start.refusal, userText);

  const accountNames = [...start.accounts, ...start.cards].map((m) => m.name);
  const context = `Today is ${start.today}. Accounts: ${JSON.stringify(start.accounts)}. Cards: ${JSON.stringify(start.cards)}.`;
  const messages: AiMessage[] = [
    ...start.history.filter((m) => m.role !== 'system').map((m): AiMessage => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text })),
    { role: 'user', content: [{ type: 'text', text: context }, { type: 'text', text: userText }] },
  ];
  const tools = toolsDefinitions();
  const toolResults: string[] = [];
  const proposalIds: string[] = [];
  const simulations: PurchaseSimulation[] = [];
  let cost = 0;
  let last: AiResponse | null = null;
  const sum = { input: 0, output: 0, cacheWrite: 0, cacheReading: 0 };

  const settle = (tx: Tx): Promise<void> =>
    settleUsage(dep.usage, tx, TURN_MAX_COST_MICROUSD, cost, {
      route: 'chat', model: last?.model ?? 'none', tokensInput: sum.input, tokensOutput: sum.output,
      tokensCacheWrite: sum.cacheWrite, tokensCacheRead: sum.cacheReading,
    });

  const comparisonsText = (): string => simulations.map(purchaseText).join('\n\n');
  const answer = async (text: string): Promise<ChatResponse> => {
    const messageId = dep.ids();
    await run(async (tx) => {
      await dep.conversations.add(tx, { id: messageId, conversationId: start.conversationId, role: 'assistant', text });
      await settle(tx);
    });
    return { type: 'response', userMessageId: start.messageId, messageId, text, proposalIds, simulations };
  };

  try {
    for (let iteration = 0; iteration <= MAX_TOOL_ITERATIONS; iteration++) {
      const r = await dep.ai.converse({ route: 'text', system: PROMPT_SYSTEM, tools, messages });
      last = r;
      cost += r.costMicroUsd;
      sum.input += r.usage.input; sum.output += r.usage.output; sum.cacheWrite += r.usage.cacheWrite; sum.cacheReading += r.usage.cacheReading;

      const usages = r.blocks.filter((b) => b.type === 'tool_use');
      if (r.stopped !== 'tool_use' || usages.length === 0) {
        const raw = r.blocks.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
        const verified = verifyNumbers(raw, { toolResults: toolResults, userMessages: [...start.history.filter((m) => m.role === 'user').map((m) => m.text), userText], accountNames }, start.today);
        return await answer(simulations.length > 0 ? comparisonsText() : raw === '' ? TEMPLATES.ai_unavailable : verified.ok ? raw : templateForNumberWithoutSource());
      }
      if (iteration === MAX_TOOL_ITERATIONS) break;

      messages.push({ role: 'assistant', content: r.blocks.map((b): AiInputBlock => (b.type === 'text' ? b : { type: 'tool_use', id: b.id, name: b.name, input: b.input })) });
      const returns: AiInputBlock[] = [];
      const compared = simulations.length;
      for (const usage of usages) {
        const result = await run((tx) => dispatchTool(dep.tools, tx, usage.name, usage.input, { messageId: start.messageId }));
        if (!result.error) {
          toolResults.push(result.content);
          if (result.simulation) simulations.push(result.simulation);
          const proposalId = proposalOf(result.content);
          if (proposalId !== null) proposalIds.push(proposalId);
        }
        returns.push({ type: 'tool_result', id: usage.id, content: result.content, error: result.error });
      }
      // A comparison is answered by the code, in the words of the core: the AI has nothing to add to it.
      if (simulations.length - compared === usages.length) return await answer(comparisonsText());
      messages.push({ role: 'user', content: returns });
    }
    await run(settle);
    return failureOf('ai_unavailable', userText);
  } catch (error) {
    await run(settle);
    return failureOf(errorReason(error), userText);
  }
}
