import type { Tx } from '../../portas/executor-transacional';
import type { NovaProposta, RepositorioPropostas } from '../../portas/repositorio-propostas';
import { drizzleDe } from './com-transacao-do-usuario';
import * as t from './schema';

export class RepositorioPropostasDrizzle implements RepositorioPropostas {
  async inserir(tx: Tx, p: NovaProposta): Promise<void> {
    await drizzleDe(tx).insert(t.propostas).values({
      id: p.id, status: 'pendente', dados: p.dados, camposFaltantes: p.camposFaltantes,
      suspeitaDuplicataDe: p.suspeitaDuplicataDe, loteId: p.loteId ?? null, mensagemId: p.mensagemId ?? null,
    } as never);
  }
}
