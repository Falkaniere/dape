import type { Tx } from '../../portas/executor-transacional';
import type { EntradaCadastro } from '../../validacao/cadastros';
import type { DependenciasDeCadastro } from './dependencias';

export async function criarCompromisso(dep: DependenciasDeCadastro, tx: Tx, e: Extract<EntradaCadastro, { tipo: 'compromissos' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.inserir(tx, {
    tipo: 'compromissos', id, descricao: e.descricao, valor: e.valor, recorrencia: e.recorrencia, diaVencimento: e.diaVencimento,
    mesVencimento: e.mesVencimento, inicio: e.inicio, fim: e.fim,
  });
  return id;
}
