import Anthropic from '@anthropic-ai/sdk';
import { AiError, type AiInputBlock, type AiOutputBlock, type AiClient, type AiMessage, type AiRequest, type AiResponse } from '../../ports/ai-client';
import type { Logger } from '../../ports/logger';
import { calculateCostMicroUsd } from './cost';
import { sortedTools } from './prefix';
import type { AiModel } from './prices';
import { routeModel, type Effort, type EffortByRoute } from './model-router';

type Options = {
  apiKey: string;
  logger: Logger;
  fetch?: typeof fetch;
  baseURL?: string;
  effort?: EffortByRoute;
  /** For evaluation only (T42/T43): pins the model and/or the effort, ignoring the router. */
  force?: { model?: AiModel; effort?: Effort };
  attempts?: number;
  now?: () => number;
};

const BETA_FALLBACK = 'server-side-fallback-2026-07-01';

function inputBlock(b: AiInputBlock): Anthropic.Beta.BetaContentBlockParam {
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

function inputMessage(m: AiMessage): Anthropic.Beta.BetaMessageParam {
  return { role: m.role, content: typeof m.content === 'string' ? m.content : m.content.map(inputBlock) };
}

function outputBlocks(content: Anthropic.Beta.BetaContentBlock[]): AiOutputBlock[] {
  const output: AiOutputBlock[] = [];
  for (const b of content) {
    if (b.type === 'text') output.push({ type: 'text', text: b.text });
    else if (b.type === 'tool_use') output.push({ type: 'tool_use', id: b.id, name: b.name, input: b.input });
  }
  return output;
}

function traduzirParada(reason: string | null): AiResponse['stopped'] {
  if (reason === 'tool_use') return 'tool_use';
  if (reason === 'max_tokens') return 'limit';
  return 'end';
}

/** Anthropic SDK adapter. Logs only route, status, duration and tokens (allowlist): never key or content. */
export function createClientAnthropic(options: Options): AiClient {
  const now = options.now ?? Date.now;
  const client = new Anthropic({
    apiKey: options.apiKey,
    maxRetries: options.attempts ?? 1,
    ...(options.fetch ? { fetch: options.fetch } : {}),
    ...(options.baseURL ? { baseURL: options.baseURL } : {}),
  });

  return {
    async converse(request: AiRequest): Promise<AiResponse> {
      const route = { ...routeModel(request.route, options.effort), ...options.force };
      const start = now();
      const record = (status: number, tokens?: number): void => {
        const event = { route: `ia:${request.route}`, status, duration_ms: now() - start };
        if (tokens === undefined) options.logger.error(event);
        else options.logger.info({ ...event, tokens });
      };
      try {
        const message = await client.beta.messages.create(
          {
            model: route.model,
            max_tokens: request.maxTokens ?? 2048,
            thinking: { type: 'adaptive' },
            output_config: { effort: route.effort, ...(request.structuredOutput ? { format: { type: 'json_schema' as const, schema: request.structuredOutput } } : {}) },
            system: [{ type: 'text', text: request.system, cache_control: { type: 'ephemeral' } }],
            ...(request.tools.length > 0 ? { tools: sortedTools(request.tools) as Anthropic.Beta.BetaToolUnion[] } : {}),
            messages: request.messages.map(inputMessage),
            ...(route.useFallback ? { betas: [BETA_FALLBACK], fallbacks: 'default' as const } : {}),
          },
          { timeout: route.timeoutMs },
        );
        const usage = message.usage;
        const tokens = usage.input_tokens + usage.output_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
        if (message.stop_reason === 'refusal') {
          record(200, tokens);
          throw new AiError('refusal');
        }
        record(200, tokens);
        return {
          blocks: outputBlocks(message.content),
          stopped: traduzirParada(message.stop_reason),
          model: message.model,
          tokens,
          usage: {
            input: usage.input_tokens,
            output: usage.output_tokens,
            cacheWrite: usage.cache_creation_input_tokens ?? 0,
            cacheReading: usage.cache_read_input_tokens ?? 0,
          },
          costMicroUsd: calculateCostMicroUsd(route.model, usage),
        };
      } catch (error) {
        if (error instanceof AiError) throw error;
        if (error instanceof Anthropic.APIConnectionTimeoutError) {
          record(408);
          throw new AiError('timeout');
        }
        record(error instanceof Anthropic.APIError && typeof error.status === 'number' ? error.status : 502);
        throw new AiError('unavailable');
      }
    },
  };
}
