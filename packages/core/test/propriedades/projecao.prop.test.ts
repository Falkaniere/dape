import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { centavos, dataCivil } from '../../src/tipos/marcas.js';
import { faturasCalculadas } from '../../src/projecao/efeitos.js';
import { projetar } from '../../src/projecao/projetar.js';
import type { Projecao } from '../../src/projecao/projetar.js';
import type { Snapshot } from '../../src/projecao/snapshot.js';
import { feriadosBancariosNacionais } from '../../src/calendario/feriados.js';
import { somarDias } from '../../src/calendario/datas.js';
import type { LancamentoSnapshot } from '../../src/projecao/snapshot.js';
import { arbitrarioDeSnapshot, HOJE, lancamentoBase } from './geradores.js';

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
  it('P3 conservação: entradas − saídas = Δcaixa, centavo exato', () => {
    fc.assert(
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

  it('P4 pagar a fatura antecipadamente não muda a posição', () => {
    fc.assert(
      fc.property(arbitrarioDeSnapshot, gasto, fc.integer({ min: 1, max: 20 }), (s, g, antecedencia) => {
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

  it('P5 desfazer = nunca ter existido (parcelas órfãs não contam)', () => {
    fc.assert(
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

  it('P6 renda variável com piso 0 não muda nada', () => {
    fc.assert(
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

  it('P8 a ordem dos arrays não importa', () => {
    fc.assert(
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

  it('P9 determinismo', () => {
    fc.assert(
      fc.property(arbitrarioDeSnapshot, gasto, (s, g) =>
        JSON.stringify(projetar(s, HOJE, param(g))) === JSON.stringify(projetar(s, HOJE, param(g))),
      ),
      { numRuns: RUNS },
    );
  });
});

