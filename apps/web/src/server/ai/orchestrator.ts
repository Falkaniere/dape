import type { ClaimsUser, ExecutorTransactional, Tx } from '../ports/executor-transactional';
import { ErrorAi } from '../ports/client-ai';
import type { BlockInputAi, ClientAi, MessageAi, ResponseAi } from '../ports/client-ai';
import type { RepositoryChats } from '../ports/repository-chats';
import { fixUsage, reserveUsage } from '../use-cases/ai/usage-control';
import type { UsageDependencies } from '../use-cases/ai/usage-control';
import { toolsDefinitions } from './tools/definitions';
import { dispatchTool } from './tools/dispatch';
import type { ToolsDependencies } from './tools/dispatch';
import { PROMPT_SYSTEM } from './prompt-system';
import { TEMPLATES, templateForNumberWithoutSource } from './templates';
import type { TemplateKey } from './templates';
import { verifyNumbers } from './verifier-numbers';

export const TOOL_MAX_ITERATIONS = 4;
export const CONTEXT_MAX_MESSAGES = 10;
/** Reserves the monthly limit before each turn (micro-USD): covers the worst case of 4 iterations on Haiku. */
export const SHIFT_MICROUSD_COST_MAX = 20_000;

export interface ChatDependencies {
  executor: ExecutorTransactional;
  ai: ClientAi;
  chats: RepositoryChats;
  usage: UsageDependencies;
  tools: ToolsDependencies;
  ids: () => string;
}

export type ChatResponse =
  | { type: 'response'; userIdMessage: string; text: string; proposalIds: string[] }
  /** AI failure (timeout, 5xx, refusal, limit, no acceptance): the app shows the manual form with the original text. */
  | { type: 'failure'; reason: TemplateKey; text: string; form: { description: string } };

function failureOf(reason: TemplateKey, textOriginal: string): ChatResponse {
  return { type: 'failure', reason, text: TEMPLATES[reason], form: { description: textOriginal } };
}

function errorReason(error: unknown): TemplateKey {
  if (error instanceof ErrorAi) return error.code === 'refusal' ? 'refusal' : error.code === 'time_exhausted' ? 'time_exhausted' : 'ai_unavailable';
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
 * One chat turn. The AI never sees balances or the record's owner; it only proposes (confirmation is another route).
 * No transaction stays open during AI calls: each step opens its own.
 */
export async function chat(dep: ChatDependencies, claims: ClaimsUser, userText: string): Promise<ChatResponse> {
  const run = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => dep.executor.withUserTransaction(claims, fn, { write: true });

  // 1) gate (consent + limit), user message and context
  const start = await run(async (tx) => {
    const reserve = await reserveUsage(dep.usage, tx, SHIFT_MICROUSD_COST_MAX);
    if (!reserve.ok) return { refusal: reserve.reason };
    const chatId = await dep.chats.chatCurrent(tx, dep.ids());
    const history = await dep.chats.last(tx, chatId, CONTEXT_MAX_MESSAGES);
    const messageId = dep.ids();
    await dep.chats.add(tx, { id: messageId, chatId, role: 'user', text: userText });
    const { snapshot } = await dep.tools.map.snapshot.load(tx);
    return {
      chatId, messageId, history,
      today: dep.usage.clock.today(),
      accounts: snapshot.accounts.map((c) => ({ id: c.id, name: c.name })),
      cards: snapshot.cards.map((c) => ({ id: c.id, name: c.name })),
    };
  });
  if ('refusal' in start) return failureOf(start.refusal, userText);

  const namesAccounts = [...start.accounts, ...start.cards].map((m) => m.name);
  const context = `Hoje é ${start.today}. Contas: ${JSON.stringify(start.accounts)}. Cartões: ${JSON.stringify(start.cards)}.`;
  const messages: MessageAi[] = [
    ...start.history.filter((m) => m.role !== 'system').map((m): MessageAi => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text })),
    { role: 'user', content: [{ type: 'text', text: context }, { type: 'text', text: userText }] },
  ];
  const tools = toolsDefinitions();
  const toolsResults: string[] = [];
  const proposalIds: string[] = [];
  let cost = 0;
  let last: ResponseAi | null = null;
  const sum = { input: 0, output: 0, cacheWrite: 0, cacheReading: 0 };

  const fix = (tx: Tx): Promise<void> =>
    fixUsage(dep.usage, tx, SHIFT_MICROUSD_COST_MAX, cost, {
      route: 'chat', model: last?.model ?? 'none', tokensInput: sum.input, tokensOutput: sum.output,
      tokensCacheWrite: sum.cacheWrite, tokensCacheReading: sum.cacheReading,
    });

  try {
    for (let iteration = 0; iteration <= TOOL_MAX_ITERATIONS; iteration++) {
      const r = await dep.ai.chat({ route: 'text', system: PROMPT_SYSTEM, tools, messages });
      last = r;
      cost += r.costMicroUsd;
      sum.input += r.usage.input; sum.output += r.usage.output; sum.cacheWrite += r.usage.cacheWrite; sum.cacheReading += r.usage.cacheReading;

      const uses = r.blocks.filter((b) => b.type === 'tool_use');
      if (r.stopped !== 'tool_use' || uses.length === 0) {
        const gross = r.blocks.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
        const verified = verifyNumbers(gross, { toolResults: toolsResults, messagesUser: [...start.history.filter((m) => m.role === 'user').map((m) => m.text), userText], namesAccounts }, start.today);
        const text = gross === '' ? TEMPLATES.ai_unavailable : verified.ok ? gross : templateForNumberWithoutSource();
        const messageId = dep.ids();
        await run(async (tx) => {
          await dep.chats.add(tx, { id: messageId, chatId: start.chatId, role: 'assistant', text });
          await fix(tx);
        });
        return { type: 'response', userIdMessage: start.messageId, text, proposalIds };
      }
      if (iteration === TOOL_MAX_ITERATIONS) break;

      messages.push({ role: 'assistant', content: r.blocks.map((b): BlockInputAi => (b.type === 'text' ? b : { type: 'tool_use', id: b.id, name: b.name, input: b.input })) });
      const returns: BlockInputAi[] = [];
      for (const usage of uses) {
        const result = await run((tx) => dispatchTool(dep.tools, tx, usage.name, usage.input, { messageId: start.messageId }));
        if (!result.error) {
          toolsResults.push(result.content);
          const proposalId = proposalOf(result.content);
          if (proposalId !== null) proposalIds.push(proposalId);
        }
        returns.push({ type: 'tool_result', id: usage.id, content: result.content, error: result.error });
      }
      messages.push({ role: 'user', content: returns });
    }
    await run(fix);
    return failureOf('ai_unavailable', userText);
  } catch (error) {
    await run(fix);
    return failureOf(errorReason(error), userText);
  }
}
