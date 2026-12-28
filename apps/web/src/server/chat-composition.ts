import { ConversationsRepositorySql } from './adapters/db/conversations-repository-sql';
import { AiUsageRepositorySql } from './adapters/db/ai-usage-repository-sql';
import { createClientAnthropic } from './adapters/ai/anthropic-client';
import type { ChatHandlerDependencies } from './use-cases/ai/handle-chat';
import { categoryCeilingDependencies, handlerDependencies, proposalsHandlerDependencies } from './composition';
import { createLogger } from './infra/logger-allowlist';
import { createMessagesLimit } from './infra/rate-limit';
import { AiError } from './ports/ai-client';
import type { AiClient } from './ports/ai-client';

/** Without ANTHROPIC_API_KEY chat stays up: every call becomes "AI unavailable" and the app shows the manual form. */
function aiClient(): AiClient {
  const key = process.env['ANTHROPIC_API_KEY'];
  if (!key) {
    return {
      converse: async () => {
        throw new AiError('unavailable');
      },
    };
  }
  return createClientAnthropic({ apiKey: key, logger: createLogger() });
}

let singleChatDependencies: ChatHandlerDependencies | undefined;

export function chatDependencies(): ChatHandlerDependencies {
  if (singleChatDependencies) return singleChatDependencies;
  const base = handlerDependencies();
  const proposals = proposalsHandlerDependencies();
  singleChatDependencies = {
    verifier: base.verifier,
    limit: createMessagesLimit({ executor: base.executor, usage: new AiUsageRepositorySql() }),
    chat: {
      executor: base.executor,
      ai: aiClient(),
      conversations: new ConversationsRepositorySql(),
      usage: { usage: new AiUsageRepositorySql(), clock: base.clock },
      tools: {
        numbers: { snapshot: proposals.snapshot, ceilings: categoryCeilingDependencies().ceilings, clock: base.clock },
        proposals: { repo: proposals.proposals, snapshot: proposals.snapshot, clock: base.clock, ids: base.ids },
      },
      ids: base.ids,
    },
  };
  return singleChatDependencies;
}
