import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { centavos, competencia, ppm } from '../../src/tipos/marcas.js';
import { gerarParcelas } from '../../src/juros/gerar-parcelas.js';

const c = competencia;

describe('gerarParcelas', () => {
  it('sem juros: 1.800 em 10x', () => {
    const r = gerarParcelas({ total: centavos(180000), n: 10, taxa: null, primeiraCompetencia: c('2027-01') });
    expect(r.valorTotal).toBe(180000);
    expect(r.parcelas).toHaveLength(10);
    expect(r.parcelas.every((p) => p.valor === 18000)).toBe(true);
    expect(r.parcelas.map((p) => p.competencia)).toEqual(
      ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10'],
    );
    expect(r.parcelas[0]).toMatchObject({ numero: 1, total: 10 });
    expect(r.parcelas[9]).toMatchObject({ numero: 10, total: 10 });
  });
  it('com juros 1,99%: valorTotal = 20028 × 10', () => {
    const r = gerarParcelas({ total: centavos(180000), n: 10, taxa: ppm(19900), primeiraCompetencia: c('2027-01') });
    expect(r.valorTotal).toBe(200280);
  });
  it('taxa 0 equivale a sem juros', () => {
    const r = gerarParcelas({ total: centavos(10000), n: 3, taxa: ppm(0), primeiraCompetencia: c('2027-01') });
    expect(r.parcelas.map((p) => p.valor)).toEqual([3334, 3333, 3333]);
  });
  it('vira o ano', () => {
    const r = gerarParcelas({ total: centavos(3000), n: 3, taxa: null, primeiraCompetencia: c('2026-12') });
    expect(r.parcelas.map((p) => p.competencia)).toEqual(['2026-12', '2027-01', '2027-02']);
  });

  it('propriedades: soma = valorTotal; com juros valorTotal >= total', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 60 }),
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.option(fc.integer({ min: 0, max: 300_000 }), { nil: null }),
        (n, extra, t) => {
          const total = centavos(n + extra);
          const r = gerarParcelas({ total, n, taxa: t === null ? null : ppm(t), primeiraCompetencia: c('2027-01') });
          const soma = r.parcelas.reduce((a, p) => a + p.valor, 0);
          return soma === r.valorTotal && r.valorTotal >= total && r.parcelas.length === n;
        },
      ),
      { numRuns: 1000 },
    );
  });
});
