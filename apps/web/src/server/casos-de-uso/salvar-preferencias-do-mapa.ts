import { z } from 'zod';
import { centavos, dataCivil, lerValorBR } from '@dape/core';
import { obterUsuarioDaRequisicao } from './obter-usuario-da-requisicao';
import type { CredenciaisDaRequisicao } from './obter-usuario-da-requisicao';
import type { RespostaHttp } from './cadastros/tratar-cadastro';
import type { ExecutorTransacional } from '../portas/executor-transacional';
import type { RepositorioPreferencias } from '../portas/repositorio-preferencias';
import type { RepositorioOperacao } from '../portas/repositorio-operacao';
import type { VerificadorSessao } from '../portas/verificador-sessao';

export interface DependenciasDasPreferencias {
  executor: ExecutorTransacional;
  verificador: VerificadorSessao;
  preferencias: RepositorioPreferencias;
  operacao: RepositorioOperacao;
}

const esquema = z.strictObject({
  idempotency_key: z.uuid(),
  gasto_diario_texto: z.string().optional(),
  estrategia_sobra: z.enum(['avalanche', 'ordem_manual']).optional(),
  data_alvo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

/** PUT/POST /api/mapa/preferencias: gasto diário, estratégia da sobra e data alvo do usuário da sessão. */
export async function salvarPreferenciasDoMapa(
  dep: DependenciasDasPreferencias,
  req: { corpo: unknown; credenciais: CredenciaisDaRequisicao },
): Promise<RespostaHttp> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  if (claims === null) return { status: 401, corpo: { erro: { campo: 'sessao', mensagem: 'Entre de novo para continuar.' } } };
  const p = esquema.safeParse(req.corpo);
  if (!p.success) {
    const issue = p.error.issues[0];
    const campo = issue?.code === 'unrecognized_keys' ? (issue.keys[0] ?? 'corpo') : String(issue?.path[0] ?? 'corpo');
    return { status: 422, corpo: { erro: { campo, mensagem: `Confira o campo "${campo}".` } } };
  }
  const alteracoes: Parameters<RepositorioPreferencias['salvar']>[1] = {};
  if (p.data.gasto_diario_texto !== undefined) {
    const texto = p.data.gasto_diario_texto.trim();
    if (/^(r\$\s*)?0+([.,]0+)?$/i.test(texto)) alteracoes.gastoDiario = centavos(0);
    else {
      const v = lerValorBR(texto);
      if (!v.ok) return { status: 422, corpo: { erro: { campo: 'gasto_diario_texto', mensagem: 'Não entendi esse valor. Use algo como 50 ou 84,90.' } } };
      alteracoes.gastoDiario = v.valor;
    }
  }
  if (p.data.estrategia_sobra !== undefined) alteracoes.estrategiaSobra = p.data.estrategia_sobra;
  if (p.data.data_alvo !== undefined) {
    try {
      alteracoes.dataAlvo = p.data.data_alvo === null ? null : dataCivil(p.data.data_alvo);
    } catch {
      return { status: 422, corpo: { erro: { campo: 'data_alvo', mensagem: 'Essa data não existe.' } } };
    }
  }
  const chave = p.data.idempotency_key;
  return dep.executor.comTransacaoDoUsuario(
    claims,
    async (tx): Promise<RespostaHttp> => {
      if ((await dep.operacao.buscarIdempotencia(tx, chave)) !== null) return { status: 200, corpo: { repetido: true } };
      await dep.preferencias.salvar(tx, alteracoes);
      await dep.operacao.registrarIdempotencia(tx, chave, '/api/mapa/preferencias', 200, null);
      await dep.operacao.registrarEvento(tx, 'atualizar', 'preferencias', null);
      return { status: 200, corpo: { ok: true } };
    },
    { escrita: true },
  );
}
