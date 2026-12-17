import * as fc from 'fast-check';
import { centavos, competencia, dataCivil, ppm } from '../../src/tipos/marcas.js';
import type { Competencia, DataCivil } from '../../src/tipos/marcas.js';
import { gerarParcelas } from '../../src/juros/gerar-parcelas.js';
import { faturaDaCompra } from '../../src/calendario/fatura-da-compra.js';
import { feriadosBancariosNacionais } from '../../src/calendario/feriados.js';
import { deDiasEpoch, paraDiasEpoch, somarMeses } from '../../src/calendario/datas.js';
import type { LancamentoSnapshot, ParcelaSnapshot, Snapshot } from '../../src/projecao/snapshot.js';

/** Geradores de Snapshot válidos para as propriedades da projeção. */

export const HOJE: DataCivil = dataCivil('2027-01-15');
const ANCORA: DataCivil = dataCivil('2026-12-31');
const base = paraDiasEpoch(ANCORA);

const comp = (n: number): Competencia => somarMeses(competencia('2027-01'), n);
export const lancamentoBase: LancamentoSnapshot = {
  id: 'base', tipo: 'despesa', valor: centavos(1), valorTotal: centavos(1), data: ANCORA, contaId: null, cartaoId: null,
  contaDestinoId: null, faturaId: null, dividaId: null, compromissoId: null, competencia: null, rendaId: null,
  aReceberId: null, estornaId: null, nParcelas: 1, origem: 'manual', idExterno: null, descricao: 'base',
};
const lancBase = (id: string): LancamentoSnapshot => ({ ...lancamentoBase, id, descricao: id });

const valor = fc.integer({ min: 100, max: 800_000 });

const especificacao = fc.record({
  saldoCC: fc.integer({ min: -100_000, max: 1_000_000 }),
  comReserva: fc.boolean(),
  saldoReserva: fc.integer({ min: 0, max: 500_000 }),
  rendas: fc.array(
    fc.oneof(
      fc.record({ tipo: fc.constant('fixa' as const), valor, dia: fc.integer({ min: 1, max: 31 }) }),
      fc.record({ tipo: fc.constant('pontual' as const), valor, mes: fc.integer({ min: 0, max: 11 }) }),
      fc.record({ tipo: fc.constant('variavel' as const), piso: fc.integer({ min: 0, max: 100_000 }) }),
    ),
    { maxLength: 3 },
  ),
  compromissos: fc.array(
    fc.record({
      valor: fc.integer({ min: 100, max: 300_000 }),
      dia: fc.integer({ min: 1, max: 31 }),
      recorrencia: fc.constantFrom('mensal' as const, 'anual' as const),
      mes: fc.integer({ min: 1, max: 12 }),
    }),
    { maxLength: 3 },
  ),
  compras: fc.array(
    fc.record({
      total: fc.integer({ min: 1000, max: 600_000 }),
      n: fc.integer({ min: 1, max: 10 }),
      dias: fc.integer({ min: -40, max: 40 }),
      juros: fc.option(fc.integer({ min: 1000, max: 150_000 }), { nil: null }),
    }),
    { maxLength: 3 },
  ),
  despesasAvista: fc.array(
    fc.record({ valor: fc.integer({ min: 100, max: 100_000 }), dias: fc.integer({ min: 1, max: 70 }) }),
    { maxLength: 3 },
  ),
  dividas: fc.array(
    fc.record({
      saldo: fc.integer({ min: 10_000, max: 2_000_000 }),
      taxa: fc.integer({ min: 10_000, max: 200_000 }),
      planejado: fc.integer({ min: 0, max: 100_000 }),
      prioridade: fc.integer({ min: 0, max: 3 }),
    }),
    { maxLength: 2 },
  ),
  aReceber: fc.array(
    fc.record({ valor: fc.integer({ min: 100, max: 100_000 }), dias: fc.integer({ min: 1, max: 200 }) }),
    { maxLength: 2 },
  ),
});

export type Especificacao = typeof especificacao extends fc.Arbitrary<infer T> ? T : never;

export function construirSnapshot(e: Especificacao): Snapshot {
  const feriados = (ano: number) => feriadosBancariosNacionais(ano);
  const s: Snapshot = {
    contas: [{ id: 'cc', nome: 'Conta Itaú', tipo: 'corrente', entraNoCaixa: true, entraNaPosicao: true }],
    saldosInformados: [{ contaId: 'cc', dividaId: null, data: ANCORA, valor: centavos(e.saldoCC) }],
    cartoes: [{ id: 'cart', nome: 'Itaú', diaFechamento: 3, diaVencimento: 10, contaPagamentoId: 'cc' }],
    faturas: [], lancamentos: [], parcelas: [], compromissos: [], rendas: [], aReceber: [], dividas: [],
  };
  if (e.comReserva) {
    s.contas.push({ id: 'res', nome: 'Reserva', tipo: 'reserva', entraNoCaixa: false, entraNaPosicao: true });
    s.saldosInformados.push({ contaId: 'res', dividaId: null, data: ANCORA, valor: centavos(e.saldoReserva) });
  }
  e.rendas.forEach((r, i) => {
    const comum = { id: `renda${i}`, inicio: dataCivil('2026-01-01'), fim: null };
    if (r.tipo === 'fixa') s.rendas.push({ ...comum, tipo: 'fixa', valor: centavos(r.valor), piso: null, dia: r.dia, competencia: null });
    else if (r.tipo === 'pontual') s.rendas.push({ ...comum, tipo: 'pontual', valor: centavos(r.valor), piso: null, dia: null, competencia: comp(r.mes) });
    else s.rendas.push({ ...comum, tipo: 'variavel', valor: null, piso: centavos(r.piso), dia: null, competencia: null });
  });
  e.compromissos.forEach((c, i) => {
    s.compromissos.push({
      id: `comp${i}`, descricao: `Compromisso ${i}`, valor: centavos(c.valor), recorrencia: c.recorrencia,
      diaVencimento: c.dia, mesVencimento: c.recorrencia === 'anual' ? c.mes : null, inicio: dataCivil('2026-01-01'), fim: null,
    });
  });
  e.compras.forEach((c, i) => {
    const data = deDiasEpoch(base + c.dias);
    const id = `compra${i}`;
    const fat = faturaDaCompra(data, s.cartoes[0] as NonNullable<(typeof s.cartoes)[0]>, [], feriados);
    const ger = gerarParcelas({ total: centavos(c.total), n: c.n, taxa: c.juros === null ? null : ppm(c.juros), primeiraCompetencia: fat.competencia });
    s.lancamentos.push({ ...lancBase(id), tipo: 'despesa', valor: centavos(c.total), valorTotal: ger.valorTotal, data, cartaoId: 'cart', nParcelas: c.n });
    ger.parcelas.forEach((p) => {
      const linha: ParcelaSnapshot = { lancamentoId: id, numero: p.numero, total: p.total, valor: p.valor, faturaId: null, venceEm: null, competencia: p.competencia };
      s.parcelas.push(linha);
    });
  });
  e.despesasAvista.forEach((d, i) => {
    s.lancamentos.push({ ...lancBase(`avista${i}`), tipo: 'despesa', valor: centavos(d.valor), valorTotal: centavos(d.valor), data: deDiasEpoch(base + d.dias), contaId: 'cc' });
  });
  e.dividas.forEach((x, i) => {
    s.dividas.push({
      id: `div${i}`, descricao: `Dívida ${i}`, taxa: ppm(x.taxa), pagamentoPlanejado: centavos(x.planejado),
      diaVencimento: 15, prioridade: x.prioridade, quitadaEm: null,
    });
    s.saldosInformados.push({ contaId: null, dividaId: `div${i}`, data: ANCORA, valor: centavos(x.saldo) });
  });
  e.aReceber.forEach((a, i) => {
    s.aReceber.push({ id: `ar${i}`, valor: centavos(a.valor), dataCombinada: deDiasEpoch(base + a.dias), quitadoEm: null });
  });
  return s;
}

export const arbitrarioDeSnapshot: fc.Arbitrary<Snapshot> = especificacao.map(construirSnapshot);
export const arbitrarioSemDividas: fc.Arbitrary<Snapshot> = especificacao.map((e) => construirSnapshot({ ...e, dividas: [] }));
export const arbitrarioDeEspecificacao: fc.Arbitrary<Especificacao> = especificacao;
