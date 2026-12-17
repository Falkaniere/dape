import { describe, expect, it } from 'vitest';
import { ErroIa } from '../../../../src/server/portas/cliente-ia';
import { criarClienteAnthropic } from '../../../../src/server/adaptadores/ia/cliente-anthropic';
import type { EventoLog, Logger } from '../../../../src/server/portas/logger';

const CHAVE = 'sk-ant-api03-SEGREDO-NUNCA-NO-LOG';

type Capturada = { url: string; corpo: Record<string, unknown>; cabecalhos: Headers };

function fetchFalso(resposta: unknown, status = 200, capturas: Capturada[] = []): typeof fetch {
  return (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    capturas.push({
      url: String(entrada),
      corpo: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
      cabecalhos: new Headers(init?.headers),
    });
    return new Response(JSON.stringify(resposta), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

function mensagem(sobrescrever: Record<string, unknown> = {}): Record<string, unknown> {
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
    ...sobrescrever,
  };
}

function loggerEspiao(): { logger: Logger; eventos: EventoLog[] } {
  const eventos: EventoLog[] = [];
  return { eventos, logger: { info: (e) => eventos.push(e), erro: (e) => eventos.push(e) } };
}

const tools = [{ name: 'consultar_mapa', description: 'Lê o mapa', input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false }, strict: true }];
const pedido = { rota: 'texto' as const, system: 'Você explica.', tools, mensagens: [{ papel: 'user' as const, conteudo: 'oi' }] };

describe('criarClienteAnthropic', () => {
  it('texto: usa Haiku com thinking adaptive, effort low e devolve custo calculado', async () => {
    const capturas: Capturada[] = [];
    const { logger } = loggerEspiao();
    const cliente = criarClienteAnthropic({ apiKey: CHAVE, fetch: fetchFalso(mensagem(), 200, capturas), logger });
    const r = await cliente.conversar(pedido);
    expect(r.blocos).toEqual([{ tipo: 'texto', texto: 'Oi' }]);
    expect(r.parou).toBe('fim');
    expect(r.custoMicroUsd).toBe(320);
    expect(r.tokens).toBe(3400);
    expect(r.uso).toEqual({ entrada: 1000, saida: 400, cacheEscrita: 0, cacheLeitura: 2000 });
    const corpo = capturas[0]!.corpo;
    expect(corpo['model']).toBe('claude-haiku-5-5');
    expect(corpo['thinking']).toEqual({ type: 'adaptive' });
    expect(corpo['output_config']).toEqual({ effort: 'low' });
    expect(corpo['fallbacks']).toBeUndefined();
    expect(corpo['tool_choice']).toBeUndefined();
  });

  it('anexo: usa Sonnet com fallbacks default e o beta server-side-fallback-2026-07-01', async () => {
    const capturas: Capturada[] = [];
    const { logger } = loggerEspiao();
    const cliente = criarClienteAnthropic({
      apiKey: CHAVE,
      fetch: fetchFalso(mensagem({ model: 'claude-sonnet-5-5' }), 200, capturas),
      logger,
    });
    await cliente.conversar({
      ...pedido,
      rota: 'anexo',
      mensagens: [{ papel: 'user', conteudo: [{ tipo: 'pdf', base64: 'QUJD' }, { tipo: 'texto', texto: 'extraia' }] }],
    });
    const c = capturas[0]!;
    expect(c.corpo['model']).toBe('claude-sonnet-5-5');
    expect(c.corpo['fallbacks']).toBe('default');
    expect(c.cabecalhos.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(c.corpo['output_config']).toEqual({ effort: 'medium' });
  });

  it('saída estruturada: manda output_config.format e omite tools quando não há', async () => {
    const capturas: Capturada[] = [];
    const { logger } = loggerEspiao();
    const cliente = criarClienteAnthropic({ apiKey: CHAVE, fetch: fetchFalso(mensagem(), 200, capturas), logger });
    await cliente.conversar({ ...pedido, rota: 'anexo', tools: [], saidaEstruturada: { type: 'object', properties: {} } });
    expect(capturas[0]!.corpo['output_config']).toEqual({ effort: 'medium', format: { type: 'json_schema', schema: { type: 'object', properties: {} } } });
    expect(capturas[0]!.corpo['tools']).toBeUndefined();
  });

  it('forcar (só avaliação) troca modelo e effort sem mexer no resto', async () => {
    const capturas: Capturada[] = [];
    const { logger } = loggerEspiao();
    const cliente = criarClienteAnthropic({ apiKey: CHAVE, fetch: fetchFalso(mensagem({ model: 'claude-sonnet-5-5' }), 200, capturas), logger, forcar: { modelo: 'claude-sonnet-5-5', effort: 'high' } });
    await cliente.conversar(pedido);
    expect(capturas[0]!.corpo['model']).toBe('claude-sonnet-5-5');
    expect(capturas[0]!.corpo['output_config']).toEqual({ effort: 'high' });
  });

  it('marca o prefixo (system) com cache_control e envia as tools em ordem canônica e strict', async () => {
    const capturas: Capturada[] = [];
    const { logger } = loggerEspiao();
    const cliente = criarClienteAnthropic({ apiKey: CHAVE, fetch: fetchFalso(mensagem(), 200, capturas), logger });
    await cliente.conversar(pedido);
    const corpo = capturas[0]!.corpo;
    expect(corpo['system']).toEqual([{ type: 'text', text: 'Você explica.', cache_control: { type: 'ephemeral' } }]);
    expect((corpo['tools'] as Array<{ strict: boolean }>)[0]!.strict).toBe(true);
  });

  it('converte tool_use da resposta e para por tool_use', async () => {
    const { logger } = loggerEspiao();
    const resposta = mensagem({
      content: [{ type: 'tool_use', id: 'tu_1', name: 'consultar_mapa', input: { a: 1 } }],
      stop_reason: 'tool_use',
    });
    const r = await criarClienteAnthropic({ apiKey: CHAVE, fetch: fetchFalso(resposta), logger }).conversar(pedido);
    expect(r.parou).toBe('tool_use');
    expect(r.blocos).toEqual([{ tipo: 'tool_use', id: 'tu_1', nome: 'consultar_mapa', entrada: { a: 1 } }]);
  });

  it('stop_reason refusal → ErroIa recusa', async () => {
    const { logger } = loggerEspiao();
    const resposta = mensagem({ content: [], stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber', explanation: 'x' } });
    const cliente = criarClienteAnthropic({ apiKey: CHAVE, fetch: fetchFalso(resposta), logger });
    await expect(cliente.conversar(pedido)).rejects.toMatchObject({ name: 'ErroIa', codigo: 'recusa' });
  });

  it('erro HTTP 500 → ErroIa indisponivel', async () => {
    const { logger } = loggerEspiao();
    const cliente = criarClienteAnthropic({
      apiKey: CHAVE,
      fetch: fetchFalso({ type: 'error', error: { type: 'api_error', message: 'x' } }, 500),
      logger,
      tentativas: 0,
    });
    const erro = await cliente.conversar(pedido).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroIa);
    expect((erro as ErroIa).codigo).toBe('indisponivel');
  });

  it('a chave nunca aparece no log, nem em caso de erro', async () => {
    const { logger, eventos } = loggerEspiao();
    await criarClienteAnthropic({ apiKey: CHAVE, fetch: fetchFalso(mensagem()), logger }).conversar(pedido);
    await criarClienteAnthropic({ apiKey: CHAVE, fetch: fetchFalso({ type: 'error', error: { type: 'api_error', message: CHAVE } }, 500), logger, tentativas: 0 })
      .conversar(pedido)
      .catch(() => undefined);
    expect(eventos.length).toBeGreaterThan(0);
    expect(JSON.stringify(eventos)).not.toContain('SEGREDO');
    expect(Object.keys(eventos[0]!).sort()).toEqual(['duracao_ms', 'rota', 'status', 'tokens']);
  });
});
