import { eq } from 'drizzle-orm';
import type { Tx } from '../../portas/executor-transacional';
import type { NovaFatura, NovaParcela, NovoLancamento, RepositorioLancamentos, ResultadoDesfazer } from '../../portas/repositorio-lancamentos';
import { drizzleDe } from './com-transacao-do-usuario';
import * as t from './schema';

export class RepositorioLancamentosDrizzle implements RepositorioLancamentos {
  async inserir(tx: Tx, l: NovoLancamento, parcelas: NovaParcela[], faturasNovas: NovaFatura[]): Promise<void> {
    const db = drizzleDe(tx);
    if (faturasNovas.length > 0) {
      await db.insert(t.faturas).values(
        faturasNovas.map((f) => ({ id: f.id, cartaoId: f.cartaoId, competencia: `${f.competencia}-01`, fechaEm: f.fechaEm, venceEm: f.venceEm })) as never,
      );
    }
    await db.insert(t.lancamentos).values({
      id: l.id, tipo: l.tipo as never, valorCentavos: BigInt(l.valor), valorTotalCentavos: BigInt(l.valorTotal), data: l.data,
      descricao: l.descricao, categoria: l.categoria, contaId: l.contaId, cartaoId: l.cartaoId, contaDestinoId: l.contaDestinoId,
      faturaId: l.faturaId, dividaId: l.dividaId, compromissoId: l.compromissoId, rendaId: l.rendaId,
      competencia: l.competencia === null ? null : `${l.competencia}-01`, estornaId: l.estornaId, parcelas: l.parcelas,
      jurosPpm: l.jurosPpm, origem: l.origem as never, propostaId: l.propostaId, documentoId: l.documentoId, duplicataDeId: l.duplicataDeId,
    } as never);
    if (parcelas.length > 0) {
      // Um único statement: a soma das parcelas é conferida no commit.
      await db.insert(t.parcelas).values(
        parcelas.map((p) => ({
          id: p.id, lancamentoId: p.lancamentoId, numero: p.numero, total: p.total, valorCentavos: BigInt(p.valor),
          faturaId: p.faturaId, venceEm: p.venceEm, competencia: `${p.competencia}-01`,
        })) as never,
      );
    }
  }

  async desfazer(tx: Tx, id: string, quando: Date): Promise<ResultadoDesfazer> {
    const db = drizzleDe(tx);
    const [atual] = await db.select({ desfeitoEm: t.lancamentos.desfeitoEm }).from(t.lancamentos).where(eq(t.lancamentos.id, id));
    if (!atual) return 'nao_encontrado';
    if (atual.desfeitoEm !== null) return 'ja_desfeito';
    await db.update(t.lancamentos).set({ desfeitoEm: quando.toISOString() }).where(eq(t.lancamentos.id, id));
    return 'desfeito';
  }

  async acharOuCriarTerceiro(tx: Tx, apelido: string, idNovo: string): Promise<string> {
    const db = drizzleDe(tx);
    const existentes = await db.select({ id: t.terceiros.id, apelido: t.terceiros.apelido }).from(t.terceiros);
    const achado = existentes.find((x) => x.apelido.toLowerCase() === apelido.toLowerCase());
    if (achado) return achado.id;
    await db.insert(t.terceiros).values({ id: idNovo, apelido } as never);
    return idNovo;
  }

  async inserirAReceber(tx: Tx, a: { id: string; terceiroId: string; lancamentoId: string; valor: number | null }): Promise<void> {
    await drizzleDe(tx).insert(t.aReceber).values({
      id: a.id, terceiroId: a.terceiroId, lancamentoId: a.lancamentoId, valorCentavos: a.valor === null ? null : BigInt(a.valor),
    } as never);
  }
}
