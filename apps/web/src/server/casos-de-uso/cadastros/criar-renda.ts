import type { Tx } from '../../portas/executor-transacional';
import type { EntradaCadastro } from '../../validacao/cadastros';
import type { DependenciasDeCadastro } from './dependencias';

export async function criarRenda(dep: DependenciasDeCadastro, tx: Tx, e: Extract<EntradaCadastro, { tipo: 'rendas' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.inserir(tx, {
    tipo: 'rendas', id, renda: e.renda, descricao: e.descricao, valor: e.valor, piso: e.piso, dia: e.dia, competencia: e.competencia,
    inicio: e.inicio, fim: e.fim, contaId: e.contaId,
  });
  return id;
}
