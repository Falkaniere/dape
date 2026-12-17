import type { Tx } from '../../portas/executor-transacional';
import type { EntradaCadastro } from '../../validacao/cadastros';
import { NaoEncontrado } from './dependencias';
import type { DependenciasDeCadastro } from './dependencias';

/** Sem delete: arquivar. Id inexistente e id de outro usuário dão o mesmo `NaoEncontrado`. */
export async function arquivar(dep: DependenciasDeCadastro, tx: Tx, e: Extract<EntradaCadastro, { tipo: 'arquivar' }>): Promise<string> {
  const achou = await dep.repo.arquivar(tx, e.alvo, e.id, dep.relogio.agora());
  if (!achou) throw new NaoEncontrado();
  return e.id;
}
