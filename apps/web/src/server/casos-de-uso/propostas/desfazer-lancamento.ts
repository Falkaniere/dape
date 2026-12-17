import type { Tx } from '../../portas/executor-transacional';
import type { RepositorioLancamentos, ResultadoDesfazer } from '../../portas/repositorio-lancamentos';
import type { Relogio } from '../../portas/relogio';

/** Preenche `desfeito_em`; nada é apagado. Idempotente: desfazer de novo devolve `ja_desfeito` (sem novo evento). */
export async function desfazerLancamento(
  dep: { lancamentos: RepositorioLancamentos; relogio: Relogio },
  tx: Tx,
  id: string,
): Promise<ResultadoDesfazer> {
  return dep.lancamentos.desfazer(tx, id, dep.relogio.agora());
}
