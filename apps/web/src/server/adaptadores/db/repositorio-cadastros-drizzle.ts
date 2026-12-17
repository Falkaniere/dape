import { eq } from 'drizzle-orm';
import type { Tx } from '../../portas/executor-transacional';
import type { AlvoArquivavel, InsercaoCadastro, RepositorioCadastros } from '../../portas/repositorio-cadastros';
import { drizzleDe } from './com-transacao-do-usuario';
import * as t from './schema';

/**
 * Escritas dos cadastros. O `user_id` nunca é enviado: o default do banco é `auth.uid()` da transação,
 * e a RLS confere. Valores em centavos entram como bigint.
 */
export class RepositorioCadastrosDrizzle implements RepositorioCadastros {
  async inserir(tx: Tx, l: InsercaoCadastro): Promise<void> {
    const db = drizzleDe(tx);
    const dinheiro = (v: number | null) => (v === null ? null : BigInt(v));
    switch (l.tipo) {
      case 'contas':
        await db.insert(t.contas).values({ id: l.id, nome: l.nome, tipo: l.conta as never, entraNoCaixa: l.entraNoCaixa, entraNaPosicao: l.entraNaPosicao } as never);
        return;
      case 'cartoes':
        await db.insert(t.cartoes).values({ id: l.id, nome: l.nome, diaFechamento: l.diaFechamento, diaVencimento: l.diaVencimento, contaPagamentoId: l.contaPagamentoId } as never);
        return;
      case 'compromissos':
        await db.insert(t.compromissos).values({
          id: l.id, descricao: l.descricao, valorCentavos: BigInt(l.valor), recorrencia: l.recorrencia as never,
          diaVencimento: l.diaVencimento, mesVencimento: l.mesVencimento, inicio: l.inicio, fim: l.fim,
        } as never);
        return;
      case 'dividas':
        await db.insert(t.dividas).values({
          id: l.id, tipo: l.divida, credor: l.credor, taxaMensalPpm: l.taxa, pagamentoPlanejadoCentavos: dinheiro(l.pagamentoPlanejado),
          diaVencimento: l.diaVencimento, prioridade: l.prioridade,
        } as never);
        return;
      case 'rendas':
        await db.insert(t.rendas).values({
          id: l.id, tipo: l.renda as never, descricao: l.descricao, valorCentavos: dinheiro(l.valor), pisoCentavos: dinheiro(l.piso),
          dia: l.dia, competencia: l.competencia === null ? null : `${l.competencia}-01`, inicio: l.inicio, fim: l.fim, contaId: l.contaId,
        } as never);
        return;
      case 'saldos':
        await db.insert(t.saldosInformados).values({
          id: l.id, contaId: l.contaId, dividaId: l.dividaId, data: l.data, valorCentavos: BigInt(l.valor), origem: 'manual',
        } as never);
        return;
    }
  }

  async arquivar(tx: Tx, alvo: AlvoArquivavel, id: string, quando: Date): Promise<boolean> {
    const db = drizzleDe(tx);
    const instante = quando.toISOString();
    const resultado =
      alvo === 'conta'
        ? await db.update(t.contas).set({ arquivadaEm: instante }).where(eq(t.contas.id, id)).returning({ id: t.contas.id })
        : alvo === 'cartao'
          ? await db.update(t.cartoes).set({ arquivadoEm: instante }).where(eq(t.cartoes.id, id)).returning({ id: t.cartoes.id })
          : alvo === 'compromisso'
            ? await db.update(t.compromissos).set({ arquivadoEm: instante }).where(eq(t.compromissos.id, id)).returning({ id: t.compromissos.id })
            : await db.update(t.rendas).set({ arquivadaEm: instante }).where(eq(t.rendas.id, id)).returning({ id: t.rendas.id });
    return resultado.length > 0;
  }
}
