import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { centavos, ppm } from '../../src/tipos/marcas.js';
import { evolucaoDivida } from '../../src/juros/evolucao-divida.js';

const evolucao = (saldo: number, taxa: number, pagamento: number, meses = 120) =>
  evolucaoDivida({ saldo: centavos(saldo), taxa: ppm(taxa), pagamento: centavos(pagamento), meses });

describe('evolucaoDivida', () => {
  it('pagamento 700 < juros 725: a dívida cresce', () => {
    const r = evolucao(500000, 145000, 70000);
    expect(r.quitaNoMes).toBeNull();
    expect(r.motivo).toBe('divida_cresce');
  });
  it('pagamento 725 = juros: estável', () => {
    const r = evolucao(500000, 145000, 72500);
    expect(r.quitaNoMes).toBeNull();
    expect(r.motivo).toBe('divida_estavel');
    expect(r.meses.every((m) => m.saldoFinal === 500000)).toBe(true);
  });
  it('pagamento 1.000 quita no mês 10 com saldo final 0', () => {
    const r = evolucao(500000, 145000, 100000);
    expect(r.quitaNoMes).toBe(10);
    expect(r.meses).toHaveLength(10);
    expect(r.meses[9]?.saldoFinal).toBe(0);
    expect(r.motivo).toBeUndefined();
  });
  it('primeiro mês: juros antes do pagamento', () => {
    const r = evolucao(500000, 145000, 100000);
    expect(r.meses[0]).toEqual({ mes: 1, saldoInicial: 500000, juros: 72500, pagamento: 100000, saldoFinal: 472500 });
  });
  it('500000 a 2% pagando 500 quita no mês 12 e o último pagamento é parcial', () => {
    const r = evolucao(500000, 20000, 50000);
    expect(r.quitaNoMes).toBe(12);
    const ultimo = r.meses[11];
    expect(ultimo?.pagamento).toBeLessThan(50000);
    expect(ultimo?.saldoFinal).toBe(0);
  });
  it('sem quitar dentro do horizonte: null sem motivo', () => {
    const r = evolucao(500000, 20000, 50000, 5);
    expect(r.quitaNoMes).toBeNull();
    expect(r.motivo).toBeUndefined();
    expect(r.meses).toHaveLength(5);
  });
  it('dívida que explode para antes de estourar o inteiro seguro', () => {
    const r = evolucao(4, 375000, 1);
    expect(r.quitaNoMes).toBeNull();
    expect(r.motivo).toBe('divida_cresce');
    expect(r.meses.length).toBeLessThan(120);
  });
  it('dívida já quitada', () => {
    expect(evolucao(0, 145000, 1000)).toEqual({ meses: [], quitaNoMes: 0 });
  });

  it('propriedade: pagamento <= juros do 1º mês nunca dá data de quitação', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000_000 }),
        fc.integer({ min: 1, max: 500_000 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (saldo, taxa, fracao) => {
          const juros1 = Math.floor((saldo * taxa + 500000) / 1_000_000);
          const pagamento = Math.max(1, Math.floor(juros1 * fracao));
          fc.pre(pagamento <= juros1);
          return evolucao(saldo, taxa, pagamento, 120).quitaNoMes === null;
        },
      ),
      { numRuns: 1000 },
    );
  });
});
