import { RepositoryChatsSql } from './adapters/db/repository-chats-sql';
import { RepositoryUsageAiSql } from './adapters/db/repository-usage-ai-sql';
import { createClientAnthropic } from './adapters/ai/client-anthropic';
import type { ChatGateDependencies } from './use-cases/ai/handle-chat';
import { mapDependencies, gateDependencies, proposalsGateDependencies } from './composition';
import { createLogger } from './infra/logger-allowlist';
import { messagesCreateLimit } from './infra/rate-limit';
import { ErrorAi } from './ports/client-ai';
import type { ClientAi } from './ports/client-ai';

/** Without ANTHROPIC_API_KEY chat stays up: every call becomes "AI unavailable" and the app shows the manual form. */
function aiClient(): ClientAi {
  const key = process.env['ANTHROPIC_API_KEY'];
  if (!key) {
    return {
      chat: async () => {
        throw new ErrorAi('unavailable');
      },
    };
  }
  return createClientAnthropic({ apiKey: key, logger: createLogger() });
}

let chatUniqueDependencies: ChatGateDependencies | undefined;

export function chatDependencies(): ChatGateDependencies {
  if (chatUniqueDependencies) return chatUniqueDependencies;
  const base = gateDependencies();
  const map = mapDependencies();
  const proposals = proposalsGateDependencies();
  chatUniqueDependencies = {
    verifier: base.verifier,
    limit: messagesCreateLimit({ executor: base.executor, usage: new RepositoryUsageAiSql() }),
    chat: {
      executor: base.executor,
      ai: aiClient(),
      chats: new RepositoryChatsSql(),
      usage: { usage: new RepositoryUsageAiSql(), clock: base.clock },
      tools: {
        map: { snapshot: map.snapshot, preferences: map.preferences, clock: base.clock },
        proposals: { repo: proposals.proposals, snapshot: proposals.snapshot, clock: base.clock, ids: base.ids },
      },
      ids: base.ids,
    },
  };
  return chatUniqueDependencies;
}
