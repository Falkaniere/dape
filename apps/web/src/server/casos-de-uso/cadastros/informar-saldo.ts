import type { Tx } from '../../portas/executor-transacional';
import type { EntradaCadastro } from '../../validacao/cadastros';
import type { DependenciasDeCadastro } from './dependencias';

/** Saldo informado = nova âncora na data de hoje (nunca se edita uma âncora antiga). */
export async function informarSaldo(dep: DependenciasDeCadastro, tx: Tx, e: Extract<EntradaCadastro, { tipo: 'saldos' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.inserir(tx, { tipo: 'saldos', id, contaId: e.contaId, dividaId: e.dividaId, data: dep.relogio.hoje(), valor: e.valor });
  return id;
}
