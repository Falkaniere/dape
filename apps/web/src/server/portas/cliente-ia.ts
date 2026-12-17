export type RotaIa = 'texto' | 'anexo';

export type DefinicaoTool = { name: string; description: string; input_schema: Record<string, unknown>; strict?: boolean };

export type BlocoEntradaIa =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'tool_use'; id: string; nome: string; entrada: unknown }
  | { tipo: 'tool_result'; id: string; conteudo: string; erro: boolean }
  | { tipo: 'pdf'; base64: string }
  | { tipo: 'imagem'; base64: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' };

export type MensagemIa = { papel: 'user' | 'assistant'; conteudo: string | readonly BlocoEntradaIa[] };

export type PedidoIa = {
  rota: RotaIa;
  system: string;
  tools: readonly DefinicaoTool[];
  mensagens: readonly MensagemIa[];
  maxTokens?: number;
  /** JSON Schema da resposta (`output_config.format`): usado na extração de documentos, sempre sem tools. */
  saidaEstruturada?: Record<string, unknown>;
};

export type BlocoSaidaIa =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'tool_use'; id: string; nome: string; entrada: unknown };

export type RespostaIa = {
  blocos: readonly BlocoSaidaIa[];
  parou: 'fim' | 'tool_use' | 'limite';
  modelo: string;
  tokens: number;
  uso: { entrada: number; saida: number; cacheEscrita: number; cacheLeitura: number };
  custoMicroUsd: number;
};

export type CodigoErroIa = 'recusa' | 'tempo_esgotado' | 'indisponivel';

export class ErroIa extends Error {
  constructor(readonly codigo: CodigoErroIa) {
    super(`erro_ia:${codigo}`);
    this.name = 'ErroIa';
  }
}

/** Porta do modelo de linguagem. A IA só lê e explica: nenhum número do usuário nasce aqui. */
export interface ClienteIa {
  conversar(pedido: PedidoIa): Promise<RespostaIa>;
}
