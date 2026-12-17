import type { CredenciaisDaRequisicao } from '../obter-usuario-da-requisicao';
import { obterUsuarioDaRequisicao } from '../obter-usuario-da-requisicao';
import type { ExecutorTransacional } from '../../portas/executor-transacional';
import type { RepositorioOperacao } from '../../portas/repositorio-operacao';
import type { VerificadorSessao } from '../../portas/verificador-sessao';
import type { RespostaHttp } from '../cadastros/tratar-cadastro';
import { confirmarProposta } from './confirmar-proposta';
import type { DependenciasDeConfirmacao } from './confirmar-proposta';
import { desfazerLancamento } from './desfazer-lancamento';

export interface DependenciasDoPortaoDePropostas extends DependenciasDeConfirmacao {
  executor: ExecutorTransacional;
  verificador: VerificadorSessao;
  operacao: RepositorioOperacao;
}

const SEM_SESSAO: RespostaHttp = { status: 401, corpo: { erro: { campo: 'sessao', mensagem: 'Entre de novo para continuar.' } } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** POST /api/propostas/:id/confirmar */
export async function tratarConfirmacao(
  dep: DependenciasDoPortaoDePropostas,
  req: { propostaId: string; corpo: { confirmar_mesmo_assim?: boolean; idempotency_key?: string } | null; credenciais: CredenciaisDaRequisicao },
): Promise<RespostaHttp> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  if (claims === null) return SEM_SESSAO;
  if (!UUID.test(req.propostaId)) return { status: 404, corpo: { erro: { campo: 'id', mensagem: 'Não encontrei isso.' } } };
  const chave = req.corpo?.idempotency_key;
  if (chave !== undefined && !UUID.test(chave)) return { status: 422, corpo: { erro: { campo: 'idempotency_key', mensagem: 'Falta a chave de idempotência (um UUID).' } } };

  return dep.executor.comTransacaoDoUsuario(
    claims,
    async (tx): Promise<RespostaHttp> => {
      if (chave !== undefined) {
        const anterior = await dep.operacao.buscarIdempotencia(tx, chave);
        if (anterior) return { status: anterior.status, corpo: { lancamento_id: anterior.recursoId, repetido: true } };
      }
      const r = await confirmarProposta(dep, tx, req.propostaId, { confirmarMesmoAssim: req.corpo?.confirmar_mesmo_assim === true });
      switch (r.tipo) {
        case 'nao_encontrada': return { status: 404, corpo: { erro: { campo: 'id', mensagem: 'Não encontrei isso.' } } };
        case 'indisponivel': return { status: 409, corpo: { erro: { campo: 'status', mensagem: 'Essa proposta não está mais pendente.' } } };
        case 'faltam_dados': return { status: 422, corpo: { erro: { campo: r.campos[0] ?? 'dados', mensagem: 'Ainda faltam dados para confirmar.' }, faltando: r.campos } };
        case 'duplicata': return { status: 409, corpo: { erro: { campo: 'duplicata', mensagem: 'Parece que isso já foi lançado.' }, suspeitas: r.suspeitas } };
        case 'ja_confirmada': return { status: 200, corpo: { lancamento_id: r.lancamentoId, repetido: true } };
        case 'confirmada':
          if (chave !== undefined) await dep.operacao.registrarIdempotencia(tx, chave, '/api/propostas/confirmar', 201, r.lancamentoId);
          await dep.operacao.registrarEvento(tx, 'confirmar', 'proposta', req.propostaId);
          return { status: 201, corpo: { lancamento_id: r.lancamentoId } };
      }
    },
    { escrita: true },
  );
}

/** POST /api/lancamentos/:id/desfazer */
export async function tratarDesfazer(
  dep: DependenciasDoPortaoDePropostas,
  req: { lancamentoId: string; credenciais: CredenciaisDaRequisicao },
): Promise<RespostaHttp> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  if (claims === null) return SEM_SESSAO;
  if (!UUID.test(req.lancamentoId)) return { status: 404, corpo: { erro: { campo: 'id', mensagem: 'Não encontrei isso.' } } };
  return dep.executor.comTransacaoDoUsuario(
    claims,
    async (tx): Promise<RespostaHttp> => {
      const r = await desfazerLancamento(dep, tx, req.lancamentoId);
      if (r === 'nao_encontrado') return { status: 404, corpo: { erro: { campo: 'id', mensagem: 'Não encontrei isso.' } } };
      if (r === 'desfeito') await dep.operacao.registrarEvento(tx, 'desfazer', 'lancamento', req.lancamentoId);
      return { status: 200, corpo: { desfeito: true, id: req.lancamentoId } };
    },
    { escrita: true },
  );
}
