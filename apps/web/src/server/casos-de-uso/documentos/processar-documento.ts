import { ErroIa } from '../../portas/cliente-ia';
import type { ClienteIa } from '../../portas/cliente-ia';
import type { ArmazenamentoDoUsuario } from '../../portas/armazenamento';
import type { ClaimsUsuario, ExecutorTransacional, Tx } from '../../portas/executor-transacional';
import type { RepositorioDocumentos } from '../../portas/repositorio-documentos';
import type { RepositorioLotes } from '../../portas/repositorio-lotes';
import { extrairDocumento } from '../../ia/extracao/extrair-documento';
import type { UsoAcumulado } from '../../ia/extracao/extrair-documento';
import { conciliarLote, linhasParaEntradas } from '../../ia/extracao/linhas-para-propostas';
import type { Conciliacao } from '../../ia/extracao/linhas-para-propostas';
import type { Extracao } from '../../ia/extracao/schema-extracao';
import { TEMPLATES } from '../../ia/templates';
import type { ChaveDeTemplate } from '../../ia/templates';
import { acertarUso, reservarUso } from '../ia/controle-de-uso';
import type { DependenciasDeUso } from '../ia/controle-de-uso';
import { criarProposta } from '../propostas/criar-proposta';
import type { DependenciasDeProposta, SaidaProposta } from '../propostas/criar-proposta';

/** Reserva do limite mensal para um documento (Sonnet): cobre uma fatura de várias páginas e a releitura por faixas. */
export const CUSTO_MAXIMO_DO_DOCUMENTO_MICROUSD = 150_000;

export interface DependenciasDoProcessamento {
  executor: ExecutorTransacional;
  documentos: RepositorioDocumentos;
  lotes: RepositorioLotes;
  armazenamento: Pick<ArmazenamentoDoUsuario, 'baixar'>;
  ia: ClienteIa;
  uso: DependenciasDeUso;
  propostas: DependenciasDeProposta;
  ids: () => string;
}

export interface ItemDoLote {
  propostaId: string;
  status: SaidaProposta['status'];
  resumo: string;
  efeitos: string[];
  faltando: { campo: string; pergunta: string }[];
  suspeitasDuplicata: string[];
  /** Duplicatas e linhas incompletas começam desmarcadas. */
  marcadaPorPadrao: boolean;
}

export type ResultadoDoProcessamento =
  | { tipo: 'lote'; loteId: string; documentoTipo: Extracao['tipo_documento']; conciliacao: Conciliacao; avisos: string[]; itens: ItemDoLote[] }
  | { tipo: 'falha'; motivo: ChaveDeTemplate; texto: string }
  | { tipo: 'nao_encontrado' };

const falha = (motivo: ChaveDeTemplate): ResultadoDoProcessamento => ({ tipo: 'falha', motivo, texto: TEMPLATES[motivo] });
const ORIGEM = { 'application/pdf': 'pdf' } as const;

/**
 * Documento → lote de propostas pendentes. A IA só extrai texto (sem tools, documento marcado como dado); cada linha vai
 * por `criarProposta` (core) e NADA afeta o Mapa até a revisão. Nenhuma transação fica aberta durante a chamada à IA.
 */
export async function processarDocumento(
  dep: DependenciasDoProcessamento,
  claims: ClaimsUsuario,
  token: string,
  entrada: { documentoId: string; meioId: string | null },
): Promise<ResultadoDoProcessamento> {
  const rodar = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => dep.executor.comTransacaoDoUsuario(claims, fn, { escrita: true });

  const inicio = await rodar(async (tx) => {
    const documento = await dep.documentos.obter(tx, entrada.documentoId);
    if (!documento) return { tipo: 'nao_encontrado' as const };
    const reserva = await reservarUso(dep.uso, tx, CUSTO_MAXIMO_DO_DOCUMENTO_MICROUSD);
    return reserva.ok ? { tipo: 'ok' as const, documento } : { tipo: 'recusa' as const, motivo: reserva.motivo };
  });
  if (inicio.tipo === 'nao_encontrado') return { tipo: 'nao_encontrado' };
  if (inicio.tipo === 'recusa') return falha(inicio.motivo);

  const uso: UsoAcumulado = { custoMicroUsd: 0, entrada: 0, saida: 0, cacheEscrita: 0, cacheLeitura: 0, modelo: 'nenhum' };
  const acertar = (tx: Tx): Promise<void> =>
    acertarUso(dep.uso, tx, CUSTO_MAXIMO_DO_DOCUMENTO_MICROUSD, uso.custoMicroUsd, {
      rota: 'documento', modelo: uso.modelo, tokensEntrada: uso.entrada, tokensSaida: uso.saida,
      tokensCacheEscrita: uso.cacheEscrita, tokensCacheLeitura: uso.cacheLeitura,
    });

  let extracao: Extracao;
  try {
    const bytes = await dep.armazenamento.baixar(token, inicio.documento.caminho);
    extracao = await extrairDocumento(dep.ia, { bytes, mime: inicio.documento.mime }, uso);
  } catch (erro) {
    await rodar(acertar);
    return falha(erro instanceof ErroIa ? (erro.codigo === 'recusa' ? 'recusa' : erro.codigo === 'tempo_esgotado' ? 'tempo_esgotado' : 'ia_indisponivel') : 'ia_indisponivel');
  }

  const origem = inicio.documento.mime in ORIGEM ? 'pdf' : 'foto';
  const loteId = dep.ids();
  const itens = await rodar(async (tx) => {
    await dep.lotes.criar(tx, { id: loteId, documentoId: entrada.documentoId, origem });
    const criados: ItemDoLote[] = [];
    for (const l of linhasParaEntradas(extracao, entrada.meioId)) {
      const p = await criarProposta(dep.propostas, tx, l.entrada, origem, { loteId, parcelaDoDocumento: l.parcelaDoDocumento });
      criados.push({
        propostaId: p.proposta_id, status: p.status, resumo: p.resumo, efeitos: p.efeitos, faltando: p.faltando,
        suspeitasDuplicata: p.suspeitas_duplicata, marcadaPorPadrao: p.status === 'pendente' && p.suspeitas_duplicata.length === 0,
      });
    }
    await dep.documentos.marcarProcessado(tx, entrada.documentoId);
    await acertar(tx);
    return criados;
  }).catch(async (erro: unknown) => {
    await rodar(acertar); // a transação do lote desfez tudo, inclusive o acerto: libera a reserva
    throw erro;
  });

  return { tipo: 'lote', loteId, documentoTipo: extracao.tipo_documento, conciliacao: conciliarLote(extracao), avisos: extracao.avisos, itens };
}
