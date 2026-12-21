import Anthropic from '@anthropic-ai/sdk';
import { ErrorAi, type BlockInputAi, type BlockOutputAi, type ClientAi, type MessageAi, type OrderAi, type ResponseAi } from '../../ports/client-ai';
import type { Logger } from '../../ports/logger';
import { computeCostMicroUsd } from './cost';
import { toolsSorted } from './prefix';
import type { ModelAi } from './prices';
import { routeModel, type Effort, type EffortByRoute } from './router-model';

type Options = {
  apiKey: string;
  logger: Logger;
  fetch?: typeof fetch;
  baseURL?: string;
  effort?: EffortByRoute;
  /** For evaluation only (T42/T43): pins the model and/or the effort, ignoring the router. */
  force?: { model?: ModelAi; effort?: Effort };
  attempts?: number;
  now?: () => number;
};

const BETA_FALLBACK = 'server-side-fallback-2026-07-01';

function inputBlock(b: BlockInputAi): Anthropic.Beta.BetaContentBlockParam {
  switch (b.type) {
    case 'text':
      return { type: 'text', text: b.text };
    case 'tool_use':
      return { type: 'tool_use', id: b.id, name: b.name, input: b.input };
    case 'tool_result':
      return { type: 'tool_result', tool_use_id: b.id, content: b.content, is_error: b.error };
    case 'pdf':
      return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b.base64 } };
    case 'image':
      return { type: 'image', source: { type: 'base64', media_type: b.mediaType, data: b.base64 } };
  }
}

function inputMessage(m: MessageAi): Anthropic.Beta.BetaMessageParam {
  return { role: m.role, content: typeof m.content === 'string' ? m.content : m.content.map(inputBlock) };
}

function outputBlocks(content: Anthropic.Beta.BetaContentBlock[]): BlockOutputAi[] {
  const output: BlockOutputAi[] = [];
  for (const b of content) {
    if (b.type === 'text') output.push({ type: 'text', text: b.text });
    else if (b.type === 'tool_use') output.push({ type: 'tool_use', id: b.id, name: b.name, input: b.input });
  }
  return output;
}

function translateStopped(reason: string | null): ResponseAi['stopped'] {
  if (reason === 'tool_use') return 'tool_use';
  if (reason === 'max_tokens') return 'limit';
  return 'end';
}

/** Anthropic SDK adapter. Logs only route, status, duration and tokens (allowlist): never key or content. */
export function createClientAnthropic(options: Options): ClientAi {
  const now = options.now ?? Date.now;
  const client = new Anthropic({
    apiKey: options.apiKey,
    maxRetries: options.attempts ?? 1,
    ...(options.fetch ? { fetch: options.fetch } : {}),
    ...(options.baseURL ? { baseURL: options.baseURL } : {}),
  });

  return {
    async chat(order: OrderAi): Promise<ResponseAi> {
      const route = { ...routeModel(order.route, options.effort), ...options.force };
      const start = now();
      const record = (status: number, tokens?: number): void => {
        const event = { route: `ai:${order.route}`, status, duration_ms: now() - start };
        if (tokens === undefined) options.logger.error(event);
        else options.logger.info({ ...event, tokens });
      };
      try {
        const message = await client.beta.messages.create(
          {
            model: route.model,
            max_tokens: order.maxTokens ?? 2048,
            thinking: { type: 'adaptive' },
            output_config: { effort: route.effort, ...(order.outputStructured ? { format: { type: 'json_schema' as const, schema: order.outputStructured } } : {}) },
            system: [{ type: 'text', text: order.system, cache_control: { type: 'ephemeral' } }],
            ...(order.tools.length > 0 ? { tools: toolsSorted(order.tools) as Anthropic.Beta.BetaToolUnion[] } : {}),
            messages: order.messages.map(inputMessage),
            ...(route.useFallback ? { betas: [BETA_FALLBACK], fallbacks: 'default' as const } : {}),
          },
          { timeout: route.timeoutMs },
        );
        const usage = message.usage;
        const tokens = usage.input_tokens + usage.output_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
        if (message.stop_reason === 'refusal') {
          record(200, tokens);
          throw new ErrorAi('refusal');
        }
        record(200, tokens);
        return {
          blocks: outputBlocks(message.content),
          stopped: translateStopped(message.stop_reason),
          model: message.model,
          tokens,
          usage: {
            input: usage.input_tokens,
            output: usage.output_tokens,
            cacheWrite: usage.cache_creation_input_tokens ?? 0,
            cacheReading: usage.cache_read_input_tokens ?? 0,
          },
          costMicroUsd: computeCostMicroUsd(route.model, usage),
        };
      } catch (error) {
        if (error instanceof ErrorAi) throw error;
        if (error instanceof Anthropic.APIConnectionTimeoutError) {
          record(408);
          throw new ErrorAi('time_exhausted');
        }
        record(error instanceof Anthropic.APIError && typeof error.status === 'number' ? error.status : 502);
        throw new ErrorAi('unavailable');
      }
    },
  };
}
