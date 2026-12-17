import { and, eq, sql } from 'drizzle-orm';
import type { Tx } from '../../portas/executor-transacional';
import type { NovaProposta, PropostaBloqueada, RepositorioPropostas } from '../../portas/repositorio-propostas';
import { drizzleDe } from './com-transacao-do-usuario';
import * as t from './schema';

export class RepositorioPropostasDrizzle implements RepositorioPropostas {
  async inserir(tx: Tx, p: NovaProposta): Promise<void> {
    await drizzleDe(tx).insert(t.propostas).values({
      id: p.id, status: 'pendente', dados: p.dados, camposFaltantes: p.camposFaltantes,
      suspeitaDuplicataDe: p.suspeitaDuplicataDe, loteId: p.loteId ?? null, mensagemId: p.mensagemId ?? null,
    } as never);
  }

  async bloquear(tx: Tx, id: string): Promise<PropostaBloqueada | null> {
    const [p] = await drizzleDe(tx).select().from(t.propostas).where(eq(t.propostas.id, id)).for('update');
    return p ? { id: p.id, status: p.status, dados: p.dados, camposFaltantes: p.camposFaltantes, lancamentoId: p.lancamentoId } : null;
  }

  async marcarConfirmada(tx: Tx, id: string, lancamentoId: string): Promise<void> {
    await drizzleDe(tx).update(t.propostas).set({ status: 'confirmada', lancamentoId }).where(eq(t.propostas.id, id));
  }

  async irmasAReceber(tx: Tx, propostaId: string): Promise<{ id: string; dados: unknown }[]> {
    const linhas = await drizzleDe(tx)
      .select({ id: t.propostas.id, dados: t.propostas.dados })
      .from(t.propostas)
      .where(and(eq(t.propostas.status, 'pendente'), sql`${t.propostas.dados} ->> 'propostaDoLancamentoId' = ${propostaId}`));
    return linhas;
  }
}
