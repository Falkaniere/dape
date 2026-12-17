import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { centavos, dataCivil, ppm } from '../../src/tipos/marcas.js';
import { faturasCalculadas } from '../../src/projecao/efeitos.js';
import { projetar } from '../../src/projecao/projetar.js';
import type { Projecao } from '../../src/projecao/projetar.js';
import type { Snapshot } from '../../src/projecao/snapshot.js';
import { feriadosBancariosNacionais } from '../../src/calendario/feriados.js';
import { somarDias } from '../../src/calendario/datas.js';
import type { LancamentoSnapshot } from '../../src/projecao/snapshot.js';
import { arbitrarioDeSnapshot, arbitrarioSemDividas, HOJE, lancamentoBase } from './geradores.js';
import type { Competencia } from '../../src/tipos/marcas.js';

const RUNS = 1000;
const param = (g: number) => ({ gastoDiario: centavos(g), estrategiaSobra: 'avalanche' as const, horizonteMeses: 24 });
const feriados = (a: number) => feriadosBancariosNacionais(a);
const gasto = fc.integer({ min: 0, max: 10_000 });

const completa = (p: Projecao) => {
  if (p.tipo !== 'completa') throw new Error('incompleta');
  return p;
};

function embaralhar<T>(v: T[], sementes: number[]): T[] {
  const r = [...v];
  for (let i = r.length - 1; i > 0; i--) {
    const j = (sementes[i % sementes.length] ?? 0) % (i + 1);
    [r[i], r[j]] = [r[j] as T, r[i] as T];
  }
  return r;
}

describe('projeção: propriedades', () => {
  it('P3 conservação: entradas − saídas = Δcaixa, centavo exato', async () => {
    await fc.assert(
      fc.property(arbitrarioDeSnapshot, gasto, (s, g) => {
        const { degraus } = completa(projetar(s, HOJE, param(g)));
        return degraus.slice(1).every((deg, i) => {
          const anterior = degraus[i];
          if (!anterior) return false;
          const saidas = deg.compromissos + deg.faturasPagas + deg.pagamentosDivida + deg.gastoDiarioTotal + deg.outrasSaidas;
          return deg.entradas - saidas === deg.caixaFimMes - anterior.caixaFimMes;
        });
      }),
      { numRuns: RUNS },
    );
  });

  it('P4 pagar a fatura antecipadamente não muda a posição (sem dívidas: com elas a sobra muda)', async () => {
    await fc.assert(
      fc.property(arbitrarioSemDividas, gasto, fc.integer({ min: 1, max: 20 }), (s, g, antecedencia) => {
        const alvo = faturasCalculadas(s, feriados).find((f) => f.total > 0);
        fc.pre(alvo !== undefined);
        if (!alvo) return true;
        const dataPagamento = somarDias(alvo.venceEm, -antecedencia);
        fc.pre(dataPagamento > dataCivil('2026-12-31'));
        const pagamento: LancamentoSnapshot = {
          ...lancamentoBase, id: 'pgto', tipo: 'pagamento_fatura', valor: alvo.total, valorTotal: alvo.total,
          data: dataPagamento, contaId: 'cc', faturaId: 'f1',
        };
        const comPagamento: Snapshot = {
          ...s,
          faturas: [...s.faturas, { id: 'f1', cartaoId: alvo.cartaoId, competencia: alvo.competencia, fechaEm: alvo.fechaEm, venceEm: alvo.venceEm, totalInformado: null }],
          lancamentos: [...s.lancamentos, pagamento],
        };
        const posicoes = (x: Snapshot) => completa(projetar(x, HOJE, param(g))).degraus.map((deg) => deg.posicaoFimMes);
        return JSON.stringify(posicoes(s)) === JSON.stringify(posicoes(comPagamento));
      }),
      { numRuns: RUNS },
    );
  });

  it('P5 desfazer = nunca ter existido (parcelas órfãs não contam)', async () => {
    await fc.assert(
      fc.property(arbitrarioDeSnapshot, gasto, fc.nat(), (s, g, i) => {
        fc.pre(s.lancamentos.length > 0);
        const alvo = s.lancamentos[i % s.lancamentos.length];
        if (!alvo) return true;
        const semAlvo: Snapshot = { ...s, lancamentos: s.lancamentos.filter((l) => l.id !== alvo.id) };
        const semAlvoENasParcelas: Snapshot = { ...semAlvo, parcelas: s.parcelas.filter((p) => p.lancamentoId !== alvo.id) };
        return JSON.stringify(projetar(semAlvo, HOJE, param(g))) === JSON.stringify(projetar(semAlvoENasParcelas, HOJE, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P6 renda variável com piso 0 não muda nada', async () => {
    await fc.assert(
      fc.property(arbitrarioDeSnapshot, gasto, (s, g) => {
        const com: Snapshot = {
          ...s,
          rendas: [...s.rendas, { id: 'bico', tipo: 'variavel', valor: null, piso: centavos(0), dia: null, competencia: null, inicio: dataCivil('2026-01-01'), fim: null }],
        };
        return JSON.stringify(projetar(s, HOJE, param(g))) === JSON.stringify(projetar(com, HOJE, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P8 a ordem dos arrays não importa', async () => {
    await fc.assert(
      fc.property(arbitrarioDeSnapshot, gasto, fc.array(fc.nat(), { minLength: 1, maxLength: 8 }), (s, g, sementes) => {
        const b: Snapshot = {
          ...s,
          contas: embaralhar(s.contas, sementes), saldosInformados: embaralhar(s.saldosInformados, sementes),
          lancamentos: embaralhar(s.lancamentos, sementes), parcelas: embaralhar(s.parcelas, sementes),
          compromissos: embaralhar(s.compromissos, sementes), rendas: embaralhar(s.rendas, sementes),
          aReceber: embaralhar(s.aReceber, sementes),
        };
        return JSON.stringify(projetar(s, HOJE, param(g))) === JSON.stringify(projetar(b, HOJE, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P9 determinismo', async () => {
    await fc.assert(
      fc.property(arbitrarioDeSnapshot, gasto, (s, g) =>
        JSON.stringify(projetar(s, HOJE, param(g))) === JSON.stringify(projetar(s, HOJE, param(g))),
      ),
      { numRuns: RUNS },
    );
  });

  const ordem = (p: Projecao): string => {
    const r = completa(p).mesSaida;
    return r === null ? '9999-99' : r;
  };

  it('P1 gastar menos nunca atrasa a saída (null = ∞)', async () => {
    await fc.assert(
      fc.property(arbitrarioDeSnapshot, gasto, gasto, (s, g1, g2) => {
        const [menor, maior] = g1 <= g2 ? [g1, g2] : [g2, g1];
        return ordem(projetar(s, HOJE, param(menor))) <= ordem(projetar(s, HOJE, param(maior)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P2 subir o piso da renda variável nunca atrasa a saída', async () => {
    const comPiso = (s: Snapshot, piso: number): Snapshot => ({
      ...s,
      rendas: [...s.rendas, { id: 'bico', tipo: 'variavel', valor: null, piso: centavos(piso), dia: null, competencia: null, inicio: dataCivil('2026-01-01'), fim: null }],
    });
    await fc.assert(
      fc.property(arbitrarioDeSnapshot, gasto, fc.integer({ min: 0, max: 300_000 }), fc.integer({ min: 0, max: 300_000 }), (s, g, a, b) => {
        const [menor, maior] = a <= b ? [a, b] : [b, a];
        return ordem(projetar(comPiso(s, maior), HOJE, param(g))) <= ordem(projetar(comPiso(s, menor), HOJE, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P7 compra no cartão + estorno total = sem a compra (posição, do mês do estorno em diante)', async () => {
    await fc.assert(
      fc.property(
        arbitrarioSemDividas, gasto, fc.integer({ min: 1000, max: 400_000 }), fc.integer({ min: 1, max: 60 }), fc.integer({ min: 0, max: 45 }),
        (s, g, valor, diasCompra, diasAteEstorno) => {
          const dataCompra = somarDias(dataCivil('2026-12-31'), diasCompra);
          const dataEstorno = somarDias(dataCompra, diasAteEstorno);
          const compra: LancamentoSnapshot = { ...lancamentoBase, id: 'p7-compra', tipo: 'despesa', valor: centavos(valor), valorTotal: centavos(valor), data: dataCompra, cartaoId: 'cart' };
          const estorno: LancamentoSnapshot = { ...lancamentoBase, id: 'p7-estorno', tipo: 'estorno', valor: centavos(valor), valorTotal: centavos(valor), data: dataEstorno, cartaoId: 'cart', estornaId: 'p7-compra' };
          const com: Snapshot = { ...s, lancamentos: [...s.lancamentos, compra, estorno] };
          const a = completa(projetar(s, HOJE, param(g))).degraus;
          const b = completa(projetar(com, HOJE, param(g))).degraus;
          const desde = a.findIndex((x) => x.competencia === (dataEstorno.slice(0, 7) as Competencia));
          const inicio = Math.max(0, desde);
          return a.slice(inicio).every((x, i) => x.posicaoFimMes === b[inicio + i]?.posicaoFimMes);
        },
      ),
      { numRuns: RUNS },
    );
  });

  it('P10 sem data falsa: sobra que não cobre os juros dá null / divida_cresce', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 100_000, max: 5_000_000 }), fc.integer({ min: 20_000, max: 200_000 }), fc.integer({ min: 0, max: 100_000 }),
        (saldoDivida, taxa, renda) => {
          const s = snapshotComUmaDivida(saldoDivida, taxa, renda);
          const juros1 = Math.floor((saldoDivida * taxa + 500_000) / 1_000_000);
          fc.pre(renda < juros1);
          const p = completa(projetar(s, dataCivil('2027-01-01'), { gastoDiario: centavos(0), estrategiaSobra: 'avalanche', horizonteMeses: 36 }));
          return p.mesSaida === null && p.motivoSemSaida === 'divida_cresce';
        },
      ),
      { numRuns: RUNS },
    );
  });
});

function snapshotComUmaDivida(saldoDivida: number, taxa: number, renda: number): Snapshot {
  return {
    contas: [{ id: 'cc', nome: 'Conta', tipo: 'corrente', entraNoCaixa: true, entraNaPosicao: true }],
    saldosInformados: [
      { contaId: 'cc', dividaId: null, data: dataCivil('2026-12-31'), valor: centavos(0) },
      { contaId: null, dividaId: 'rot', data: dataCivil('2026-12-31'), valor: centavos(saldoDivida) },
    ],
    cartoes: [], faturas: [], lancamentos: [], parcelas: [], compromissos: [], aReceber: [],
    rendas: [{ id: 'r', tipo: 'fixa', valor: centavos(renda), piso: null, dia: 5, competencia: null, inicio: dataCivil('2026-01-01'), fim: null }],
    dividas: [{ id: 'rot', descricao: 'Rotativo', taxa: ppm(taxa), pagamentoPlanejado: centavos(0), diaVencimento: 15, prioridade: 1, quitadaEm: null }],
  };
}
