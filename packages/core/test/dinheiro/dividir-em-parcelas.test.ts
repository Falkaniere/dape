import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { centavos } from '../../src/tipos/marcas.js';
import { dividirEmParcelas } from '../../src/dinheiro/dividir-em-parcelas.js';

describe('dividirEmParcelas', () => {
  it('10000 / 3', () => expect(dividirEmParcelas(centavos(10000), 3)).toEqual([3334, 3333, 3333]));
  it('10000 / 7 (resto inteiro na 1ª)', () => {
    expect(dividirEmParcelas(centavos(10000), 7)).toEqual([1432, 1428, 1428, 1428, 1428, 1428, 1428]);
  });
  it('180000 / 10', () => expect(dividirEmParcelas(centavos(180000), 10)).toEqual(Array(10).fill(18000)));
  it('n = 1 devolve o total', () => expect(dividirEmParcelas(centavos(500), 1)).toEqual([500]));
  it('n inválido lança', () => {
    expect(() => dividirEmParcelas(centavos(100), 0)).toThrow();
    expect(() => dividirEmParcelas(centavos(100), 1.5)).toThrow();
  });
  it('total menor que n lança', () => expect(() => dividirEmParcelas(centavos(2), 3)).toThrow());

  it('propriedade: soma exata, tamanho n, todas > 0, 2..n iguais', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 120 }), fc.integer({ min: 0, max: 10_000_000 }), (n, extra) => {
        const total = centavos(n + extra);
        const p = dividirEmParcelas(total, n);
        const soma = p.reduce((a, b) => a + b, 0);
        return soma === total && p.length === n && p.every((v) => v > 0) && p.slice(1).every((v) => v === p[1]);
      }),
      { numRuns: 1000 },
    );
  });
});
