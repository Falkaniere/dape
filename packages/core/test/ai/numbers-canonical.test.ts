import { describe, expect, it } from 'vitest';
import { cents, period, dateCivil, ppm } from '../../src/types/brands';
import { sameNumber, numbersCanonical } from '../../src/ai/numbers-canonical';
import type { NumberCanonical } from '../../src/ai/numbers-canonical';

const today = dateCivil('2027-01-05');
const value = (n: number): NumberCanonical => ({ type: 'value', cents: cents(n) });
const integer = (n: number): NumberCanonical => ({ type: 'integer', n });
const has = (list: NumberCanonical[], n: NumberCanonical) => list.some((x) => sameNumber(x, n));

describe('numbersCanonical', () => {
  it('"mercado 84,90" contains a value 8490', () => {
    expect(numbersCanonical('mercado 84,90', today)).toEqual([value(8490)]);
  });
  it('R$ 84,90 and 84,90 are the same number', () => {
    const a = numbersCanonical('R$ 84,90', today)[0] as NumberCanonical;
    const b = numbersCanonical('84,90', today)[0] as NumberCanonical;
    expect(sameNumber(a, b)).toBe(true);
  });
  it('"sobram R$ 1.300" gera valor 130000', () => {
    expect(numbersCanonical('sobram R$ 1.300', today)).toEqual([value(130000)]);
  });
  it('"10x" generates integer 10', () => expect(numbersCanonical('tv em 10x', today)).toEqual([integer(10)]));
  it('"10 vezes" and "10 parcelas" too', () => {
    expect(numbersCanonical('10 vezes', today)).toEqual([integer(10)]);
    expect(numbersCanonical('10 parcelas', today)).toEqual([integer(10)]);
  });
  it('"2%" gera percentual 20000 ppm e "14,5%" gera 145000', () => {
    expect(numbersCanonical('2% ao mês', today)).toEqual([{ type: 'percent', ppm: ppm(20000) }]);
    expect(numbersCanonical('juros de 14,5%', today)).toEqual([{ type: 'percent', ppm: ppm(145000) }]);
  });
  it('"12/03" generates a date; "12/03/2026" too', () => {
    expect(numbersCanonical('dia 12/03', today)).toContainEqual({ type: 'date', date: '2026-03-12' });
    expect(numbersCanonical('em 12/03/2026', today)).toEqual([{ type: 'date', date: '2026-03-12' }]);
  });
  it('"maio de 2027" and "maio/2027" generate a period (without becoming an integer)', () => {
    expect(numbersCanonical('você sai em maio de 2027', today)).toEqual([{ type: 'period', c: '2027-05' }]);
    expect(numbersCanonical('maio/2027', today)).toEqual([{ type: 'period', c: period('2027-05') }]);
    expect(numbersCanonical('Março de 2027', today)).toEqual([{ type: 'period', c: '2027-03' }]);
  });
  it('a bare number generates integer and value (n × 100)', () => {
    const r = numbersCanonical('uns 80 reais', today);
    expect(r).toEqual(expect.arrayContaining([integer(80), value(8000)]));
  });
  it('"1,8 mil" generates value 180000', () => expect(has(numbersCanonical('mais ou menos 1,8 mil', today), value(180000))).toBe(true));
  it('a value without decimals with a thousands separator: "4.500" → 450000 and integer 4500', () => {
    const r = numbersCanonical('ganho 4.500', today);
    expect(r).toEqual(expect.arrayContaining([value(450000), integer(4500)]));
  });
  it('R$ 0,00 is the zero value', () => expect(numbersCanonical('sobra R$ 0,00', today)).toEqual([value(0)]));
  it('the sign is ignored (absolute value)', () => expect(numbersCanonical('falta −R$ 1.090,00', today)).toEqual([value(109000)]));
  it('numbers inside names are read: "Itaú 360" → 360', () => {
    expect(has(numbersCanonical('Itaú 360', today), integer(360))).toBe(true);
  });
  it('trailing punctuation does not become part of the number', () => {
    expect(numbersCanonical('Custou R$ 84,90.', today)).toEqual([value(8490)]);
  });
  it('text without a number returns an empty list', () => expect(numbersCanonical('oi, tudo bem?', today)).toEqual([]));
});

describe('sameNumber', () => {
  it('integer n is equivalent to value n×100 (and only that)', () => {
    expect(sameNumber(integer(1300), value(130000))).toBe(true);
    expect(sameNumber(value(130000), integer(1300))).toBe(true);
    expect(sameNumber(integer(1300), value(130001))).toBe(false);
  });
  it('different types are not confused', () => {
    expect(sameNumber({ type: 'percent', ppm: ppm(20000) }, integer(2))).toBe(false);
    expect(sameNumber({ type: 'date', date: dateCivil('2027-01-05') }, integer(2027))).toBe(false);
  });
});
