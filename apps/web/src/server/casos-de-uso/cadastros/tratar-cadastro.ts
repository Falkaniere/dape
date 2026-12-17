import type { CredenciaisDaRequisicao } from '../obter-usuario-da-requisicao';
import { obterUsuarioDaRequisicao } from '../obter-usuario-da-requisicao';
import type { ExecutorTransacional, Tx } from '../../portas/executor-transacional';
import type { RepositorioOperacao } from '../../portas/repositorio-operacao';
import type { VerificadorSessao } from '../../portas/verificador-sessao';
import { validarCadastro } from '../../validacao/cadastros';
import type { EntradaCadastro } from '../../validacao/cadastros';
import { arquivar } from './arquivar';
import { criarCartao } from './criar-cartao';
import { criarCompromisso } from './criar-compromisso';
import { criarConta } from './criar-conta';
import { criarDivida } from './criar-divida';
import { criarRenda } from './criar-renda';
import { NaoEncontrado } from './dependencias';
import type { DependenciasDeCadastro } from './dependencias';
import { informarSaldo } from './informar-saldo';

export interface DependenciasDoPortao extends DependenciasDeCadastro {
  executor: ExecutorTransacional;
  verificador: VerificadorSessao;
  operacao: RepositorioOperacao;
}

export interface RespostaHttp {
  status: number;
  corpo: unknown;
}

async function executar(dep: DependenciasDeCadastro, tx: Tx, e: EntradaCadastro): Promise<string> {
  switch (e.tipo) {
    case 'contas': return criarConta(dep, tx, e);
    case 'cartoes': return criarCartao(dep, tx, e);
    case 'compromissos': return criarCompromisso(dep, tx, e);
    case 'dividas': return criarDivida(dep, tx, e);
    case 'rendas': return criarRenda(dep, tx, e);
    case 'saldos': return informarSaldo(dep, tx, e);
    case 'arquivar': return arquivar(dep, tx, e);
  }
}

/**
 * Portão dos cadastros: sessão → validação (422 amigável) → transação do usuário com lock →
 * idempotência (mesma chave = mesmo id, uma linha só) → escrita → evento de auditoria.
 */
export async function tratarCadastro(
  dep: DependenciasDoPortao,
  req: { tipo: string; corpo: unknown; credenciais: CredenciaisDaRequisicao; chaveDoCabecalho: string | null },
): Promise<RespostaHttp> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  if (claims === null) return { status: 401, corpo: { erro: { campo: 'sessao', mensagem: 'Entre de novo para continuar.' } } };

  const corpo =
    req.chaveDoCabecalho !== null && typeof req.corpo === 'object' && req.corpo !== null && !('idempotency_key' in req.corpo)
      ? { ...req.corpo, idempotency_key: req.chaveDoCabecalho }
      : req.corpo;
  const validado = validarCadastro(req.tipo, corpo, dep.relogio.hoje());
  if (!validado.ok) return { status: 422, corpo: { erro: validado.erro } };
  const entrada = validado.valor;

  try {
    return await dep.executor.comTransacaoDoUsuario(
      claims,
      async (tx) => {
        const anterior = await dep.operacao.buscarIdempotencia(tx, entrada.idempotencyKey);
        if (anterior !== null) return { status: anterior.status, corpo: { id: anterior.recursoId, repetido: true } };
        const id = await executar(dep, tx, entrada);
        const rota = `/api/cadastros/${entrada.tipo}`;
        await dep.operacao.registrarIdempotencia(tx, entrada.idempotencyKey, rota, 201, id);
        await dep.operacao.registrarEvento(tx, entrada.tipo === 'arquivar' ? 'arquivar' : 'criar', entrada.tipo === 'arquivar' ? entrada.alvo : entrada.tipo, id);
        return { status: 201, corpo: { id } };
      },
      { escrita: true },
    );
  } catch (erro) {
    if (erro instanceof NaoEncontrado) return { status: 404, corpo: { erro: { campo: 'id', mensagem: 'Não encontrei isso.' } } };
    throw erro;
  }
}
