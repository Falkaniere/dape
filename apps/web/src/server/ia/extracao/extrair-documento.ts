import { ErroIa } from '../../portas/cliente-ia';
import type { BlocoEntradaIa, ClienteIa, RespostaIa } from '../../portas/cliente-ia';
import { dividirPdf } from './dividir-pdf';
import { PEDIDO_DE_EXTRACAO, PROMPT_EXTRACAO } from './prompt-extracao';
import { esquemaExtracao, jsonSchemaDaExtracao } from './schema-extracao';
import type { Extracao } from './schema-extracao';

export const PAGINAS_POR_FAIXA = 4;

export interface UsoAcumulado {
  custoMicroUsd: number;
  entrada: number;
  saida: number;
  cacheEscrita: number;
  cacheLeitura: number;
  modelo: string;
}

export interface ArquivoParaExtrair {
  bytes: Uint8Array;
  mime: string;
}

function base64De(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function blocoDoArquivo(a: ArquivoParaExtrair): BlocoEntradaIa {
  if (a.mime === 'application/pdf') return { tipo: 'pdf', base64: base64De(a.bytes) };
  return { tipo: 'imagem', base64: base64De(a.bytes), mediaType: a.mime as 'image/jpeg' | 'image/png' | 'image/webp' };
}

function somar(uso: UsoAcumulado, r: RespostaIa): void {
  uso.custoMicroUsd += r.custoMicroUsd;
  uso.entrada += r.uso.entrada;
  uso.saida += r.uso.saida;
  uso.cacheEscrita += r.uso.cacheEscrita;
  uso.cacheLeitura += r.uso.cacheLeitura;
  uso.modelo = r.modelo;
}

/** Uma chamada, sem tools, com saída estruturada. `limite` (max_tokens) é sinalizado ao chamador, que reprocessa por faixas. */
async function extrairUma(ia: ClienteIa, arquivo: ArquivoParaExtrair, uso: UsoAcumulado): Promise<Extracao | 'limite'> {
  const r = await ia.conversar({
    rota: 'anexo',
    system: PROMPT_EXTRACAO,
    tools: [],
    mensagens: [{ papel: 'user', conteudo: [blocoDoArquivo(arquivo), { tipo: 'texto', texto: PEDIDO_DE_EXTRACAO }] }],
    saidaEstruturada: jsonSchemaDaExtracao(),
    maxTokens: 16_000,
  });
  somar(uso, r);
  if (r.parou === 'limite') return 'limite';
  const texto = r.blocos.flatMap((b) => (b.tipo === 'texto' ? [b.texto] : [])).join('');
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    throw new ErroIa('indisponivel');
  }
  const lido = esquemaExtracao.safeParse(json);
  if (!lido.success) throw new ErroIa('indisponivel');
  return lido.data;
}

/**
 * Extrai o documento. Se a resposta estourar `max_tokens`, reprocessa o PDF por faixas de páginas e junta as linhas
 * (o total e os vencimentos vêm da primeira faixa que os trouxer). Recusa e erros sobem como `ErroIa`.
 */
export async function extrairDocumento(ia: ClienteIa, arquivo: ArquivoParaExtrair, uso: UsoAcumulado): Promise<Extracao> {
  const inteira = await extrairUma(ia, arquivo, uso);
  if (inteira !== 'limite') return inteira;
  if (arquivo.mime !== 'application/pdf') throw new ErroIa('indisponivel');

  const faixas = await dividirPdf(arquivo.bytes, PAGINAS_POR_FAIXA);
  if (faixas.length < 2) throw new ErroIa('indisponivel');
  const partes: Extracao[] = [];
  for (const bytes of faixas) {
    const parte = await extrairUma(ia, { bytes, mime: 'application/pdf' }, uso);
    if (parte === 'limite') throw new ErroIa('indisponivel');
    partes.push(parte);
  }
  const primeiro = (campo: 'emissor_texto' | 'fechamento_texto' | 'vencimento_texto' | 'total_texto'): string | null => partes.map((p) => p[campo]).find((v) => v !== null) ?? null;
  return {
    tipo_documento: partes[0]?.tipo_documento ?? 'outro',
    emissor_texto: primeiro('emissor_texto'),
    fechamento_texto: primeiro('fechamento_texto'),
    vencimento_texto: primeiro('vencimento_texto'),
    total_texto: primeiro('total_texto'),
    linhas: partes.flatMap((p) => p.linhas),
    avisos: [...partes.flatMap((p) => p.avisos), `Documento lido em ${faixas.length} faixas de páginas.`],
  };
}
