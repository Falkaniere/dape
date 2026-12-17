import type { Tx } from '../../portas/executor-transacional';
import type { EntradaCadastro } from '../../validacao/cadastros';
import type { DependenciasDeCadastro } from './dependencias';

export async function criarConta(dep: DependenciasDeCadastro, tx: Tx, e: Extract<EntradaCadastro, { tipo: 'contas' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.inserir(tx, { tipo: 'contas', id, nome: e.nome, conta: e.conta, entraNoCaixa: e.entraNoCaixa, entraNaPosicao: e.entraNaPosicao });
  return id;
}
