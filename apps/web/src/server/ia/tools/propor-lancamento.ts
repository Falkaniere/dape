import { criarProposta } from '../../casos-de-uso/propostas/criar-proposta';
import type { ContextoDoLote, DependenciasDeProposta } from '../../casos-de-uso/propostas/criar-proposta';
import type { Tx } from '../../portas/executor-transacional';
import { esquemaEntradaLancamento } from '../../validacao/entrada-lancamento';
import { erroDeEntrada, resultadoOk } from './definicoes';
import type { ResultadoTool } from './definicoes';

/** Só propõe (a gravação exige confirmação do usuário na rota de confirmar). O dono do registro vem da transação. */
export async function proporLancamento(
  dep: DependenciasDeProposta,
  tx: Tx,
  entradaBruta: unknown,
  contexto: ContextoDoLote = {},
): Promise<ResultadoTool> {
  const entrada = esquemaEntradaLancamento.safeParse(entradaBruta);
  if (!entrada.success) return erroDeEntrada('propor_lancamento');
  return resultadoOk(await criarProposta(dep, tx, entrada.data, 'chat', contexto));
}
