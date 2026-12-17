import { z } from 'zod';
import { obterUsuarioDaRequisicao } from '../obter-usuario-da-requisicao';
import type { CredenciaisDaRequisicao } from '../obter-usuario-da-requisicao';
import type { RespostaHttp } from '../cadastros/tratar-cadastro';
import type { VerificadorSessao } from '../../portas/verificador-sessao';
import { exportarCsvDeLancamentos, exportarJson } from './exportar-dados';
import type { DependenciasDaExportacao } from './exportar-dados';
import { excluirConta } from './excluir-conta';
import type { DependenciasDaExclusao } from './excluir-conta';

const SEM_SESSAO: RespostaHttp = { status: 401, corpo: { erro: { campo: 'sessao', mensagem: 'Entre de novo para continuar.' } } };

export type RespostaDeExportacao =
  | { tipo: 'erro'; resposta: RespostaHttp }
  | { tipo: 'arquivo'; nome: string; contentType: string; pedacos: AsyncGenerator<string> };

/** GET /api/conta/exportar?formato=json|csv. O arquivo é gerado aos pedaços; nada é gravado em disco. */
export async function tratarExportacao(
  dep: DependenciasDaExportacao & { verificador: VerificadorSessao },
  req: { formato: string | null; credenciais: CredenciaisDaRequisicao },
): Promise<RespostaDeExportacao> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  if (claims === null) return { tipo: 'erro', resposta: SEM_SESSAO };
  if (req.formato === 'csv') return { tipo: 'arquivo', nome: 'dape-lancamentos.csv', contentType: 'text/csv; charset=utf-8', pedacos: exportarCsvDeLancamentos(dep, claims) };
  if (req.formato === 'json' || req.formato === null) return { tipo: 'arquivo', nome: 'dape-meus-dados.json', contentType: 'application/json; charset=utf-8', pedacos: exportarJson(dep, claims) };
  return { tipo: 'erro', resposta: { status: 422, corpo: { erro: { campo: 'formato', mensagem: 'Escolha json ou csv.' } } } };
}

const corpoDaExclusao = z.strictObject({ confirmacao: z.string().max(40), codigo: z.string().max(12) });
const MENSAGENS = {
  confirmacao: 'Digite a palavra "excluir" para confirmar.',
  sem_email: 'Sua conta não tem e-mail para receber o código. Fale com o suporte.',
  codigo: 'Esse código não confere ou já venceu. Peça um novo.',
} as const;

/** POST /api/conta/excluir. Irreversível: exige "excluir" digitado e o código OTP do e-mail da sessão. */
export async function tratarExclusao(
  dep: { exclusao: DependenciasDaExclusao; verificador: VerificadorSessao },
  req: { corpo: unknown; credenciais: CredenciaisDaRequisicao },
): Promise<RespostaHttp> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  if (claims === null) return SEM_SESSAO;
  const corpo = corpoDaExclusao.safeParse(req.corpo);
  if (!corpo.success) return { status: 422, corpo: { erro: { campo: 'confirmacao', mensagem: MENSAGENS.confirmacao } } };
  const r = await excluirConta(dep.exclusao, claims, corpo.data);
  if (r.tipo === 'excluida') return { status: 200, corpo: { ok: true } };
  return { status: r.motivo === 'codigo' ? 403 : 422, corpo: { erro: { campo: r.motivo, mensagem: MENSAGENS[r.motivo] } } };
}
