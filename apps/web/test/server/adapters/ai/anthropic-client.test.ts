import { describe, expect, it } from 'vitest';
import { AiError } from '../../../../src/server/ports/ai-client';
import { createClientAnthropic } from '../../../../src/server/adapters/ai/anthropic-client';
import type { EventLog, Logger } from '../../../../src/server/ports/logger';

const KEY = 'sk-ant-api03-SEGREDO-NUNCA-NO-LOG';

type Captured = { url: string; body: Record<string, unknown>; headers: Headers };

function fetchFake(response: unknown, status = 200, captures: Captured[] = []): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    captures.push({
      url: String(input),
      body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
      headers: new Headers(init?.headers),
    });
    return new Response(JSON.stringify(response), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

function message(override: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: [{ type: 'text', text: 'Oi' }],
    stop_reason: 'end_turn',
    stop_details: null,
    stop_sequence: null,
    usage: { input_tokens: 1000, output_tokens: 400, cache_creation_input_tokens: 0, cache_read_input_tokens: 2000 },
    ...override,
  };
}

function loggerSpy(): { logger: Logger; events: EventLog[] } {
  const events: EventLog[] = [];
  return { events, logger: { info: (e) => events.push(e), error: (e) => events.push(e) } };
}

const tools = [{ name: 'query_numbers', description: 'Lê o mapa', input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false }, strict: true }];
const request = { route: 'text' as const, system: 'Você explica.', tools, messages: [{ role: 'user' as const, content: 'oi' }] };

describe('createClientAnthropic', () => {
  it('text: uses Haiku with adaptive thinking, low effort and returns the computed cost', async () => {
    const captures: Captured[] = [];
    const { logger } = loggerSpy();
    const client = createClientAnthropic({ apiKey: KEY, fetch: fetchFake(message(), 200, captures), logger });
    const r = await client.converse(request);
    expect(r.blocks).toEqual([{ type: 'text', text: 'Oi' }]);
    expect(r.stopped).toBe('end');
    expect(r.costMicroUsd).toBe(320);
    expect(r.tokens).toBe(3400);
    expect(r.usage).toEqual({ input: 1000, output: 400, cacheWrite: 0, cacheReading: 2000 });
    const body = captures[0]!.body;
    expect(body['model']).toBe('claude-haiku-5-5');
    expect(body['thinking']).toEqual({ type: 'adaptive' });
    expect(body['output_config']).toEqual({ effort: 'low' });
    expect(body['fallbacks']).toBeUndefined();
    expect(body['tool_choice']).toBeUndefined();
  });

  it('attachment: uses Sonnet with default fallbacks and the server-side-fallback-2026-07-01 beta', async () => {
    const captures: Captured[] = [];
    const { logger } = loggerSpy();
    const client = createClientAnthropic({
      apiKey: KEY,
      fetch: fetchFake(message({ model: 'claude-sonnet-5-5' }), 200, captures),
      logger,
    });
    await client.converse({
      ...request,
      route: 'attachment',
      messages: [{ role: 'user', content: [{ type: 'pdf', base64: 'QUJD' }, { type: 'text', text: 'extraia' }] }],
    });
    const c = captures[0]!;
    expect(c.body['model']).toBe('claude-sonnet-5-5');
    expect(c.body['fallbacks']).toBe('default');
    expect(c.headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(c.body['output_config']).toEqual({ effort: 'medium' });
  });

  it('structured output: sends output_config.format and omits tools when there are none', async () => {
    const captures: Captured[] = [];
    const { logger } = loggerSpy();
    const client = createClientAnthropic({ apiKey: KEY, fetch: fetchFake(message(), 200, captures), logger });
    await client.converse({ ...request, route: 'attachment', tools: [], structuredOutput: { type: 'object', properties: {} } });
    expect(captures[0]!.body['output_config']).toEqual({ effort: 'medium', format: { type: 'json_schema', schema: { type: 'object', properties: {} } } });
    expect(captures[0]!.body['tools']).toBeUndefined();
  });

  it('force (evaluation only) swaps model and effort without touching the rest', async () => {
    const captures: Captured[] = [];
    const { logger } = loggerSpy();
    const client = createClientAnthropic({ apiKey: KEY, fetch: fetchFake(message({ model: 'claude-sonnet-5-5' }), 200, captures), logger, force: { model: 'claude-sonnet-5-5', effort: 'high' } });
    await client.converse(request);
    expect(captures[0]!.body['model']).toBe('claude-sonnet-5-5');
    expect(captures[0]!.body['output_config']).toEqual({ effort: 'high' });
  });

  it('marks the prefix (system) with cache_control and sends the tools in canonical order and strict', async () => {
    const captures: Captured[] = [];
    const { logger } = loggerSpy();
    const client = createClientAnthropic({ apiKey: KEY, fetch: fetchFake(message(), 200, captures), logger });
    await client.converse(request);
    const body = captures[0]!.body;
    expect(body['system']).toEqual([{ type: 'text', text: 'Você explica.', cache_control: { type: 'ephemeral' } }]);
    expect((body['tools'] as Array<{ strict: boolean }>)[0]!.strict).toBe(true);
  });

  it('converts the response\'s tool_use and stops on tool_use', async () => {
    const { logger } = loggerSpy();
    const response = message({
      content: [{ type: 'tool_use', id: 'tu_1', name: 'query_numbers', input: { a: 1 } }],
      stop_reason: 'tool_use',
    });
    const r = await createClientAnthropic({ apiKey: KEY, fetch: fetchFake(response), logger }).converse(request);
    expect(r.stopped).toBe('tool_use');
    expect(r.blocks).toEqual([{ type: 'tool_use', id: 'tu_1', name: 'query_numbers', input: { a: 1 } }]);
  });

  it('stop_reason refusal → ErroIa recusa', async () => {
    const { logger } = loggerSpy();
    const response = message({ content: [], stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber', explanation: 'x' } });
    const client = createClientAnthropic({ apiKey: KEY, fetch: fetchFake(response), logger });
    await expect(client.converse(request)).rejects.toMatchObject({ name: 'ErroIa', code: 'refusal' });
  });

  it('erro HTTP 500 → ErroIa indisponivel', async () => {
    const { logger } = loggerSpy();
    const client = createClientAnthropic({
      apiKey: KEY,
      fetch: fetchFake({ type: 'error', error: { type: 'api_error', message: 'x' } }, 500),
      logger,
      attempts: 0,
    });
    const error = await client.converse(request).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiError);
    expect((error as AiError).code).toBe('unavailable');
  });

  it('the key never appears in the log, not even on error', async () => {
    const { logger, events } = loggerSpy();
    await createClientAnthropic({ apiKey: KEY, fetch: fetchFake(message()), logger }).converse(request);
    await createClientAnthropic({ apiKey: KEY, fetch: fetchFake({ type: 'error', error: { type: 'api_error', message: KEY } }, 500), logger, attempts: 0 })
      .converse(request)
      .catch(() => undefined);
    expect(events.length).toBeGreaterThan(0);
    expect(JSON.stringify(events)).not.toContain('SEGREDO');
    expect(Object.keys(events[0]!).sort()).toEqual(['duration_ms', 'route', 'status', 'tokens']);
  });
});
