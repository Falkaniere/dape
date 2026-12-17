import { z } from 'zod';
import { obterUsuarioDaRequisicao } from '../obter-usuario-da-requisicao';
import type { CredenciaisDaRequisicao } from '../obter-usuario-da-requisicao';
import type { RespostaHttp } from '../cadastros/tratar-cadastro';
import type { ExecutorTransacional } from '../../portas/executor-transacional';
import type { RepositorioOperacao } from '../../portas/repositorio-operacao';
import type { RepositorioUsoIa } from '../../portas/repositorio-uso-ia';
import type { VerificadorSessao } from '../../portas/verificador-sessao';
import { VERSAO_DO_TERMO } from './controle-de-uso';

export interface DependenciasDoConsentimento {
  executor: ExecutorTransacional;
  verificador: VerificadorSessao;
  uso: RepositorioUsoIa;
  operacao: RepositorioOperacao;
}

const esquema = z.strictObject({ versao: z.string() });

/** POST aceita o termo vigente; DELETE retira o aceite. Sem aceite vigente o chat recusa (T41). */
export async function tratarConsentimento(
  dep: DependenciasDoConsentimento,
  req: { metodo: 'POST' | 'DELETE'; corpo: unknown; credenciais: CredenciaisDaRequisicao },
): Promise<RespostaHttp> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  if (claims === null) return { status: 401, corpo: { erro: { campo: 'sessao', mensagem: 'Entre de novo para continuar.' } } };
  if (req.metodo === 'DELETE') {
    await dep.executor.comTransacaoDoUsuario(claims, async (tx) => {
      await dep.uso.revogarConsentimento(tx);
      await dep.operacao.registrarEvento(tx, 'revogar', 'consentimento', null);
    }, { escrita: true });
    return { status: 200, corpo: { ok: true } };
  }
  const p = esquema.safeParse(req.corpo);
  if (!p.success || p.data.versao !== VERSAO_DO_TERMO) {
    return { status: 422, corpo: { erro: { campo: 'versao', mensagem: 'Esse termo mudou. Recarregue a página e leia de novo.' } } };
  }
  await dep.executor.comTransacaoDoUsuario(claims, async (tx) => {
    if (await dep.uso.consentimentoVigente(tx, VERSAO_DO_TERMO)) return;
    await dep.uso.aceitarConsentimento(tx, VERSAO_DO_TERMO);
    await dep.operacao.registrarEvento(tx, 'aceitar', 'consentimento', null);
  }, { escrita: true });
  return { status: 200, corpo: { ok: true, versao: VERSAO_DO_TERMO } };
}
