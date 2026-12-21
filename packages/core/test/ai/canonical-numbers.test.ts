import { describe, expect, it } from 'vitest';
import { cents, referenceMonth, civilDate, ppm } from '../../src/types/brands';
import { sameNumber, canonicalNumbers } from '../../src/ai/canonical-numbers';
import type { CanonicalNumber } from '../../src/ai/canonical-numbers';

const today = civilDate('2027-01-05');
const amount = (n: number): CanonicalNumber => ({ type: 'amount', cents: cents(n) });
const integer = (n: number): CanonicalNumber => ({ type: 'integer', n });
const has = (list: CanonicalNumber[], n: CanonicalNumber) => list.some((x) => sameNumber(x, n));

describe('canonicalNumbers', () => {
  it('"mercado 84,90" contains an amount 8490', () => {
    expect(canonicalNumbers('mercado 84,90', today)).toEqual([amount(8490)]);
  });
  it('R$ 84,90 and 84,90 are the same number', () => {
    const a = canonicalNumbers('R$ 84,90', today)[0] as CanonicalNumber;
    const b = canonicalNumbers('84,90', today)[0] as CanonicalNumber;
    expect(sameNumber(a, b)).toBe(true);
  });
  it('"sobram R$ 1.300" gera valor 130000', () => {
    expect(canonicalNumbers('sobram R$ 1.300', today)).toEqual([amount(130000)]);
  });
  it('"10x" gera inteiro 10', () => expect(canonicalNumbers('tv em 10x', today)).toEqual([integer(10)]));
  it('"10 vezes" and "10 parcelas" too', () => {
    expect(canonicalNumbers('10 vezes', today)).toEqual([integer(10)]);
    expect(canonicalNumbers('10 parcelas', today)).toEqual([integer(10)]);
  });
  it('"2%" gera percentual 20000 ppm e "14,5%" gera 145000', () => {
    expect(canonicalNumbers('2% ao mês', today)).toEqual([{ type: 'percentage', ppm: ppm(20000) }]);
    expect(canonicalNumbers('juros de 14,5%', today)).toEqual([{ type: 'percentage', ppm: ppm(145000) }]);
  });
  it('"12/03" yields a date; "12/03/2026" too', () => {
    expect(canonicalNumbers('dia 12/03', today)).toContainEqual({ type: 'date', date: '2026-03-12' });
    expect(canonicalNumbers('em 12/03/2026', today)).toEqual([{ type: 'date', date: '2026-03-12' }]);
  });
  it('"maio de 2027" and "maio/2027" yield a reference month (without becoming an integer)', () => {
    expect(canonicalNumbers('você sai em maio de 2027', today)).toEqual([{ type: 'referenceMonth', c: '2027-05' }]);
    expect(canonicalNumbers('maio/2027', today)).toEqual([{ type: 'referenceMonth', c: referenceMonth('2027-05') }]);
    expect(canonicalNumbers('Março de 2027', today)).toEqual([{ type: 'referenceMonth', c: '2027-03' }]);
  });
  it('a bare number yields an integer and an amount (n × 100)', () => {
    const r = canonicalNumbers('uns 80 reais', today);
    expect(r).toEqual(expect.arrayContaining([integer(80), amount(8000)]));
  });
  it('"1,8 mil" gera valor 180000', () => expect(has(canonicalNumbers('mais ou menos 1,8 mil', today), amount(180000))).toBe(true));
  it('amount without decimals with a thousands dot: "4.500" → 450000 and integer 4500', () => {
    const r = canonicalNumbers('ganho 4.500', today);
    expect(r).toEqual(expect.arrayContaining([amount(450000), integer(4500)]));
  });
  it('R$ 0,00 is the zero amount', () => expect(canonicalNumbers('sobra R$ 0,00', today)).toEqual([amount(0)]));
  it('the sign is ignored (absolute value)', () => expect(canonicalNumbers('falta −R$ 1.090,00', today)).toEqual([amount(109000)]));
  it('numbers inside names are read: "Itaú 360" → 360', () => {
    expect(has(canonicalNumbers('Itaú 360', today), integer(360))).toBe(true);
  });
  it('trailing punctuation does not become part of the number', () => {
    expect(canonicalNumbers('Custou R$ 84,90.', today)).toEqual([amount(8490)]);
  });
  it('text without a number returns an empty list', () => expect(canonicalNumbers('oi, tudo bem?', today)).toEqual([]));
});

describe('sameNumber', () => {
  it('integer n equals amount n×100 (and only that)', () => {
    expect(sameNumber(integer(1300), amount(130000))).toBe(true);
    expect(sameNumber(amount(130000), integer(1300))).toBe(true);
    expect(sameNumber(integer(1300), amount(130001))).toBe(false);
  });
  it('different types are not confused', () => {
    expect(sameNumber({ type: 'percentage', ppm: ppm(20000) }, integer(2))).toBe(false);
    expect(sameNumber({ type: 'date', date: civilDate('2027-01-05') }, integer(2027))).toBe(false);
  });
});
