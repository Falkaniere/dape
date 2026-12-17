import { z } from 'zod';
import { obterUsuarioDaRequisicao, extrairTokenDaRequisicao } from '../obter-usuario-da-requisicao';
import type { CredenciaisDaRequisicao } from '../obter-usuario-da-requisicao';
import type { RespostaHttp } from '../cadastros/tratar-cadastro';
import type { VerificadorSessao } from '../../portas/verificador-sessao';
import { decidirLote } from './decidir-lote';
import type { DependenciasDaDecisao } from './decidir-lote';
import { processarDocumento } from './processar-documento';
import type { DependenciasDoProcessamento } from './processar-documento';

export interface DependenciasDoPortaoDeDocumentos {
  verificador: VerificadorSessao;
  processamento: DependenciasDoProcessamento;
  decisao: DependenciasDaDecisao;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEM_SESSAO: RespostaHttp = { status: 401, corpo: { erro: { campo: 'sessao', mensagem: 'Entre de novo para continuar.' } } };
const NAO_ENCONTRADO: RespostaHttp = { status: 404, corpo: { erro: { campo: 'id', mensagem: 'Não encontrei isso.' } } };
const corpoDeProcessar = z.strictObject({ meio_id: z.string().nullable() });
const corpoDeDecidir = z.discriminatedUnion('modo', [
  z.strictObject({ modo: z.literal('todas') }),
  z.strictObject({ modo: z.literal('descartar') }),
  z.strictObject({ modo: z.literal('selecionadas'), ids: z.array(z.string().regex(UUID)).max(500) }),
]);

/** POST /api/documentos/:id/processar. Falha de IA é 200 com `tipo: falha` (a tela abre o formulário manual). */
export async function tratarProcessamento(
  dep: DependenciasDoPortaoDeDocumentos,
  req: { documentoId: string; corpo: unknown; credenciais: CredenciaisDaRequisicao },
): Promise<RespostaHttp> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  const token = extrairTokenDaRequisicao(req.credenciais);
  if (claims === null || token === null) return SEM_SESSAO;
  if (!UUID.test(req.documentoId)) return NAO_ENCONTRADO;
  const corpo = corpoDeProcessar.safeParse(req.corpo ?? { meio_id: null });
  if (!corpo.success) return { status: 422, corpo: { erro: { campo: 'meio_id', mensagem: 'Escolha a conta ou o cartão do documento.' } } };
  const r = await processarDocumento(dep.processamento, claims, token, { documentoId: req.documentoId, meioId: corpo.data.meio_id });
  return r.tipo === 'nao_encontrado' ? NAO_ENCONTRADO : { status: 200, corpo: r };
}

/** POST /api/lotes/:id/decidir. */
export async function tratarDecisaoDoLote(
  dep: DependenciasDoPortaoDeDocumentos,
  req: { loteId: string; corpo: unknown; credenciais: CredenciaisDaRequisicao },
): Promise<RespostaHttp> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  if (claims === null) return SEM_SESSAO;
  if (!UUID.test(req.loteId)) return NAO_ENCONTRADO;
  const corpo = corpoDeDecidir.safeParse(req.corpo);
  if (!corpo.success) return { status: 422, corpo: { erro: { campo: 'modo', mensagem: 'Escolha confirmar todas, confirmar selecionadas ou descartar.' } } };
  const r = await decidirLote(dep.decisao, claims, req.loteId, corpo.data);
  return r.tipo === 'nao_encontrado' ? NAO_ENCONTRADO : { status: 200, corpo: r };
}
