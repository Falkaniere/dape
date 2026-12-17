import type { Tx } from '../../portas/executor-transacional';
import type { EntradaCadastro } from '../../validacao/cadastros';
import type { DependenciasDeCadastro } from './dependencias';

/** Cria a dívida e, se o saldo foi informado, a âncora de saldo dela (saldo = última âncora + pagamentos). */
export async function criarDivida(dep: DependenciasDeCadastro, tx: Tx, e: Extract<EntradaCadastro, { tipo: 'dividas' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.inserir(tx, {
    tipo: 'dividas', id, divida: e.divida, credor: e.credor, taxa: e.taxa, pagamentoPlanejado: e.pagamentoPlanejado,
    diaVencimento: e.diaVencimento, prioridade: e.prioridade,
  });
  if (e.saldo !== null) {
    await dep.repo.inserir(tx, { tipo: 'saldos', id: dep.ids(), contaId: null, dividaId: id, data: dep.relogio.hoje(), valor: e.saldo });
  }
  return id;
}
