import { z } from 'zod';
import { obterUsuarioDaRequisicao } from '../obter-usuario-da-requisicao';
import type { CredenciaisDaRequisicao } from '../obter-usuario-da-requisicao';
import type { RespostaHttp } from '../cadastros/tratar-cadastro';
import { esquemaEntradaLancamento } from '../../validacao/entrada-lancamento';
import type { DependenciasDoPortaoDePropostas } from './portao-propostas';
import { registrarLancamentoManual } from './registrar-lancamento-manual';
import type { ResultadoManual } from './registrar-lancamento-manual';

const esquema = esquemaEntradaLancamento.extend({ idempotency_key: z.uuid(), confirmar_mesmo_assim: z.boolean().optional() });

/** Aborta a transação (rollback) sem gravar proposta órfã quando há duplicata ou faltam dados. */
class Abortar extends Error {
  constructor(readonly resposta: RespostaHttp) {
    super('abortar');
  }
}

function resposta(r: ResultadoManual): RespostaHttp {
  switch (r.tipo) {
    case 'criado': return { status: 201, corpo: { lancamento_id: r.lancamentoId, resumo: r.resumo, efeitos: r.efeitos } };
    case 'faltando': return { status: 422, corpo: { erro: { campo: r.faltando[0]?.campo ?? 'dados', mensagem: r.faltando[0]?.pergunta ?? '' }, faltando: r.faltando, resumo: r.resumo } };
    case 'duplicata': return { status: 409, corpo: { erro: { campo: 'duplicata', mensagem: 'Parece que isso já foi lançado.' }, suspeitas: r.suspeitas } };
    case 'indisponivel': return { status: 409, corpo: { erro: { campo: 'status', mensagem: 'Não foi possível confirmar agora.' } } };
  }
}

/** POST /api/lancamentos (formulário manual). Clique duplo em "Salvar" cria 1 lançamento (mesma `idempotency_key`). */
export async function tratarLancamentoManual(
  dep: DependenciasDoPortaoDePropostas,
  req: { corpo: unknown; credenciais: CredenciaisDaRequisicao; chaveDoCabecalho: string | null },
): Promise<RespostaHttp> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  if (claims === null) return { status: 401, corpo: { erro: { campo: 'sessao', mensagem: 'Entre de novo para continuar.' } } };

  const bruto = typeof req.corpo === 'object' && req.corpo !== null && req.chaveDoCabecalho !== null && !('idempotency_key' in req.corpo)
    ? { ...req.corpo, idempotency_key: req.chaveDoCabecalho } : req.corpo;
  const parse = esquema.safeParse(bruto);
  if (!parse.success) {
    const issue = parse.error.issues[0];
    const campo = issue?.code === 'unrecognized_keys' ? (issue.keys[0] ?? 'corpo') : String(issue?.path[0] ?? 'corpo');
    return { status: 422, corpo: { erro: { campo, mensagem: issue?.code === 'unrecognized_keys' ? `O campo "${campo}" não é aceito.` : `Confira o campo "${campo}".` } } };
  }
  const { idempotency_key: chave, confirmar_mesmo_assim: mesmoAssim, ...entrada } = parse.data;

  try {
    return await dep.executor.comTransacaoDoUsuario(
      claims,
      async (tx): Promise<RespostaHttp> => {
        const anterior = await dep.operacao.buscarIdempotencia(tx, chave);
        if (anterior !== null) return { status: 200, corpo: { lancamento_id: anterior.recursoId, repetido: true } };
        const r = await registrarLancamentoManual(dep, tx, entrada, { confirmarMesmoAssim: mesmoAssim === true });
        if (r.tipo !== 'criado') throw new Abortar(resposta(r));
        await dep.operacao.registrarIdempotencia(tx, chave, '/api/lancamentos', 201, r.lancamentoId);
        await dep.operacao.registrarEvento(tx, 'criar', 'lancamento', r.lancamentoId);
        return resposta(r);
      },
      { escrita: true },
    );
  } catch (erro) {
    if (erro instanceof Abortar) return erro.resposta;
    throw erro;
  }
}
