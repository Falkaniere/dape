import type { Tx } from '../../portas/executor-transacional';
import type { EntradaCadastro } from '../../validacao/cadastros';
import type { DependenciasDeCadastro } from './dependencias';

export async function criarCartao(dep: DependenciasDeCadastro, tx: Tx, e: Extract<EntradaCadastro, { tipo: 'cartoes' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.inserir(tx, {
    tipo: 'cartoes', id, nome: e.nome, diaFechamento: e.diaFechamento, diaVencimento: e.diaVencimento, contaPagamentoId: e.contaPagamentoId,
  });
  return id;
}
