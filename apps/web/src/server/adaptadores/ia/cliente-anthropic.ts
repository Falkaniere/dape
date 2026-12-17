import Anthropic from '@anthropic-ai/sdk';
import { ErroIa, type BlocoEntradaIa, type BlocoSaidaIa, type ClienteIa, type MensagemIa, type PedidoIa, type RespostaIa } from '../../portas/cliente-ia';
import type { Logger } from '../../portas/logger';
import { calcularCustoMicroUsd } from './custo';
import { ferramentasOrdenadas } from './prefixo';
import type { ModeloIa } from './precos';
import { rotearModelo, type Esforco, type EsforcoPorRota } from './roteador-modelo';

type Opcoes = {
  apiKey: string;
  logger: Logger;
  fetch?: typeof fetch;
  baseURL?: string;
  esforco?: EsforcoPorRota;
  /** Só para a avaliação (T42/T43): fixa o modelo e/ou o esforço, ignorando o roteador. */
  forcar?: { modelo?: ModeloIa; effort?: Esforco };
  tentativas?: number;
  agora?: () => number;
};

const BETA_FALLBACK = 'server-side-fallback-2026-07-01';

function blocoDeEntrada(b: BlocoEntradaIa): Anthropic.Beta.BetaContentBlockParam {
  switch (b.tipo) {
    case 'texto':
      return { type: 'text', text: b.texto };
    case 'tool_use':
      return { type: 'tool_use', id: b.id, name: b.nome, input: b.entrada };
    case 'tool_result':
      return { type: 'tool_result', tool_use_id: b.id, content: b.conteudo, is_error: b.erro };
    case 'pdf':
      return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b.base64 } };
    case 'imagem':
      return { type: 'image', source: { type: 'base64', media_type: b.mediaType, data: b.base64 } };
  }
}

function mensagemDeEntrada(m: MensagemIa): Anthropic.Beta.BetaMessageParam {
  return { role: m.papel, content: typeof m.conteudo === 'string' ? m.conteudo : m.conteudo.map(blocoDeEntrada) };
}

function blocosDeSaida(conteudo: Anthropic.Beta.BetaContentBlock[]): BlocoSaidaIa[] {
  const saida: BlocoSaidaIa[] = [];
  for (const b of conteudo) {
    if (b.type === 'text') saida.push({ tipo: 'texto', texto: b.text });
    else if (b.type === 'tool_use') saida.push({ tipo: 'tool_use', id: b.id, nome: b.name, entrada: b.input });
  }
  return saida;
}

function traduzirParada(motivo: string | null): RespostaIa['parou'] {
  if (motivo === 'tool_use') return 'tool_use';
  if (motivo === 'max_tokens') return 'limite';
  return 'fim';
}

/** Adaptador do SDK da Anthropic. Loga só rota, status, duração e tokens (allowlist): nunca chave nem conteúdo. */
export function criarClienteAnthropic(opcoes: Opcoes): ClienteIa {
  const agora = opcoes.agora ?? Date.now;
  const cliente = new Anthropic({
    apiKey: opcoes.apiKey,
    maxRetries: opcoes.tentativas ?? 1,
    ...(opcoes.fetch ? { fetch: opcoes.fetch } : {}),
    ...(opcoes.baseURL ? { baseURL: opcoes.baseURL } : {}),
  });

  return {
    async conversar(pedido: PedidoIa): Promise<RespostaIa> {
      const rota = { ...rotearModelo(pedido.rota, opcoes.esforco), ...opcoes.forcar };
      const inicio = agora();
      const registrar = (status: number, tokens?: number): void => {
        const evento = { rota: `ia:${pedido.rota}`, status, duracao_ms: agora() - inicio };
        if (tokens === undefined) opcoes.logger.erro(evento);
        else opcoes.logger.info({ ...evento, tokens });
      };
      try {
        const mensagem = await cliente.beta.messages.create(
          {
            model: rota.modelo,
            max_tokens: pedido.maxTokens ?? 2048,
            thinking: { type: 'adaptive' },
            output_config: { effort: rota.effort, ...(pedido.saidaEstruturada ? { format: { type: 'json_schema' as const, schema: pedido.saidaEstruturada } } : {}) },
            system: [{ type: 'text', text: pedido.system, cache_control: { type: 'ephemeral' } }],
            ...(pedido.tools.length > 0 ? { tools: ferramentasOrdenadas(pedido.tools) as Anthropic.Beta.BetaToolUnion[] } : {}),
            messages: pedido.mensagens.map(mensagemDeEntrada),
            ...(rota.usarFallback ? { betas: [BETA_FALLBACK], fallbacks: 'default' as const } : {}),
          },
          { timeout: rota.timeoutMs },
        );
        const uso = mensagem.usage;
        const tokens = uso.input_tokens + uso.output_tokens + (uso.cache_creation_input_tokens ?? 0) + (uso.cache_read_input_tokens ?? 0);
        if (mensagem.stop_reason === 'refusal') {
          registrar(200, tokens);
          throw new ErroIa('recusa');
        }
        registrar(200, tokens);
        return {
          blocos: blocosDeSaida(mensagem.content),
          parou: traduzirParada(mensagem.stop_reason),
          modelo: mensagem.model,
          tokens,
          uso: {
            entrada: uso.input_tokens,
            saida: uso.output_tokens,
            cacheEscrita: uso.cache_creation_input_tokens ?? 0,
            cacheLeitura: uso.cache_read_input_tokens ?? 0,
          },
          custoMicroUsd: calcularCustoMicroUsd(rota.modelo, uso),
        };
      } catch (erro) {
        if (erro instanceof ErroIa) throw erro;
        if (erro instanceof Anthropic.APIConnectionTimeoutError) {
          registrar(408);
          throw new ErroIa('tempo_esgotado');
        }
        registrar(erro instanceof Anthropic.APIError && typeof erro.status === 'number' ? erro.status : 502);
        throw new ErroIa('indisponivel');
      }
    },
  };
}
