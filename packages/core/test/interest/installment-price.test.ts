import { describe, expect, it } from 'vitest';
import { cents, ppm } from '../../src/types/brands';
import { installmentPrice } from '../../src/interest/installment-price';

describe('installmentPrice', () => {
  it('R$ 1.000 at 2% in 12x = R$ 94,56', () => expect(installmentPrice(cents(100000), ppm(20000), 12)).toBe(9456));
  it('1,800 at 1.99% in 10x', () => expect(installmentPrice(cents(180000), ppm(19900), 10)).toBe(20028));
  it('5,000 at 3.5% in 24x', () => expect(installmentPrice(cents(500000), ppm(35000), 24)).toBe(31136));
  it('n = 1 devolve principal + juros', () => expect(installmentPrice(cents(100000), ppm(20000), 1)).toBe(102000));
  it('a rate of 0 throws (use splitInInstallments)', () => expect(() => installmentPrice(cents(1000), ppm(0), 3)).toThrow());
  it('an invalid n throws', () => expect(() => installmentPrice(cents(1000), ppm(100), 0)).toThrow());
  it('never falls below the prorated principal (total >= principal)', () => {
    expect(installmentPrice(cents(100), ppm(1000), 3) * 3).toBeGreaterThanOrEqual(100);
  });
});
