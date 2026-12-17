import { describe, expect, it } from 'vitest';
import { centavos, ppm } from '../../src/tipos/marcas.js';
import { parcelaPrice } from '../../src/juros/parcela-price.js';

describe('parcelaPrice', () => {
  it('R$ 1.000 a 2% em 12x = R$ 94,56', () => expect(parcelaPrice(centavos(100000), ppm(20000), 12)).toBe(9456));
  it('1.800 a 1,99% em 10x', () => expect(parcelaPrice(centavos(180000), ppm(19900), 10)).toBe(20028));
  it('5.000 a 3,5% em 24x', () => expect(parcelaPrice(centavos(500000), ppm(35000), 24)).toBe(31136));
  it('n = 1 devolve principal + juros', () => expect(parcelaPrice(centavos(100000), ppm(20000), 1)).toBe(102000));
  it('taxa 0 lança (use dividirEmParcelas)', () => expect(() => parcelaPrice(centavos(1000), ppm(0), 3)).toThrow());
  it('n inválido lança', () => expect(() => parcelaPrice(centavos(1000), ppm(100), 0)).toThrow());
  it('nunca fica abaixo do principal rateado (total >= principal)', () => {
    expect(parcelaPrice(centavos(100), ppm(1000), 3) * 3).toBeGreaterThanOrEqual(100);
  });
});
