import { and, eq, isNull } from 'drizzle-orm';
import type { Snapshot } from '@dape/core';
import type { Tx } from '../../portas/executor-transacional';
import type { RepositorioSnapshot } from '../../portas/repositorio-snapshot';
import { drizzleDe } from './com-transacao-do-usuario';
import {
  paraCentavos, paraCentavosOuNulo, paraCompetencia, paraCompetenciaOuNula, paraData, paraDataOuNula, paraPpmOuNulo,
} from './conversores';
import * as t from './schema';

/** Lê o snapshot completo do usuário da transação. A RLS garante o escopo; só lançamentos vigentes e cadastros ativos. */
export class RepositorioSnapshotDrizzle implements RepositorioSnapshot {
  async versaoDados(tx: Tx): Promise<number> {
    const [u] = await drizzleDe(tx).select({ versao: t.usuarios.versaoDados }).from(t.usuarios);
    return u?.versao ?? 0;
  }

  async carregar(tx: Tx): Promise<{ snapshot: Snapshot; versaoDados: number }> {
    const db = drizzleDe(tx);

    const [usuario] = await db.select({ versao: t.usuarios.versaoDados }).from(t.usuarios);
    const contas = await db.select().from(t.contas).where(isNull(t.contas.arquivadaEm));
    const saldos = await db.select().from(t.saldosInformados);
    const cartoes = await db.select().from(t.cartoes);
    const faturas = await db.select().from(t.faturas);
    const lancamentos = await db.select().from(t.lancamentos).where(isNull(t.lancamentos.desfeitoEm));
    const parcelas = await db
      .select({ p: t.parcelas })
      .from(t.parcelas)
      .innerJoin(t.lancamentos, and(eq(t.parcelas.userId, t.lancamentos.userId), eq(t.parcelas.lancamentoId, t.lancamentos.id)))
      .where(isNull(t.lancamentos.desfeitoEm));
    const compromissos = await db.select().from(t.compromissos).where(isNull(t.compromissos.arquivadoEm));
    const rendas = await db.select().from(t.rendas).where(isNull(t.rendas.arquivadaEm));
    const aReceber = await db.select().from(t.aReceber);
    const dividas = await db.select().from(t.dividas);

    const snapshot: Snapshot = {
      contas: contas.map((c) => ({ id: c.id, nome: c.nome, tipo: c.tipo, entraNoCaixa: c.entraNoCaixa, entraNaPosicao: c.entraNaPosicao })),
      saldosInformados: saldos.map((s) => ({ contaId: s.contaId, dividaId: s.dividaId, data: paraData(s.data), valor: paraCentavos(s.valorCentavos) })),
      cartoes: cartoes.map((c) => ({
        id: c.id, nome: c.nome, diaFechamento: c.diaFechamento, diaVencimento: c.diaVencimento, contaPagamentoId: c.contaPagamentoId,
      })),
      faturas: faturas.map((f) => ({
        id: f.id, cartaoId: f.cartaoId, competencia: paraCompetencia(f.competencia), fechaEm: paraData(f.fechaEm),
        venceEm: paraData(f.venceEm), totalInformado: paraCentavosOuNulo(f.totalInformadoCentavos),
      })),
      lancamentos: lancamentos.map((l) => ({
        id: l.id, tipo: l.tipo, valor: paraCentavos(l.valorCentavos), valorTotal: paraCentavos(l.valorTotalCentavos),
        data: paraData(l.data), contaId: l.contaId, cartaoId: l.cartaoId, contaDestinoId: l.contaDestinoId, faturaId: l.faturaId,
        dividaId: l.dividaId, compromissoId: l.compromissoId, competencia: paraCompetenciaOuNula(l.competencia), rendaId: l.rendaId,
        aReceberId: l.aReceberId, estornaId: l.estornaId, nParcelas: l.parcelas, origem: l.origem, idExterno: l.idExterno,
        descricao: l.descricao,
      })),
      parcelas: parcelas.map(({ p }) => ({
        lancamentoId: p.lancamentoId, numero: p.numero, total: p.total, valor: paraCentavos(p.valorCentavos), faturaId: p.faturaId,
        venceEm: paraDataOuNula(p.venceEm), competencia: paraCompetencia(p.competencia),
      })),
      compromissos: compromissos.map((c) => ({
        id: c.id, descricao: c.descricao, valor: paraCentavos(c.valorCentavos), recorrencia: c.recorrencia,
        diaVencimento: c.diaVencimento, mesVencimento: c.mesVencimento, inicio: paraData(c.inicio), fim: paraDataOuNula(c.fim),
      })),
      rendas: rendas.map((r) => ({
        id: r.id, tipo: r.tipo, valor: paraCentavosOuNulo(r.valorCentavos), piso: paraCentavosOuNulo(r.pisoCentavos), dia: r.dia,
        competencia: paraCompetenciaOuNula(r.competencia), inicio: paraData(r.inicio), fim: paraDataOuNula(r.fim),
      })),
      aReceber: aReceber.map((a) => ({
        id: a.id, valor: paraCentavosOuNulo(a.valorCentavos), dataCombinada: paraDataOuNula(a.dataCombinada), quitadoEm: paraDataOuNula(a.quitadoEm),
      })),
      dividas: dividas.map((d) => ({
        id: d.id, descricao: d.credor, taxa: paraPpmOuNulo(d.taxaMensalPpm), pagamentoPlanejado: paraCentavosOuNulo(d.pagamentoPlanejadoCentavos),
        diaVencimento: d.diaVencimento, prioridade: d.prioridade, quitadaEm: paraDataOuNula(d.quitadaEm),
      })),
    };
    return { snapshot, versaoDados: usuario?.versao ?? 0 };
  }
}
