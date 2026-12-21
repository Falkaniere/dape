import { describe, expect, it } from 'vitest';
import { parseInterestText } from '../../src/interest/parse-interest-text';

describe('parseInterestText', () => {
  it('no interest', () => expect(parseInterestText('sem juros')).toEqual({ ok: true, value: null }));
  it.each([
    ['2% ao mês', 20000],
    ['2% a.m.', 20000],
    ['2 por cento ao mês', 20000],
    ['2,5% a.m.', 25000],
    ['14,5% ao mes', 145000],
    ['1,99% a.m', 19900],
    ['2% mensal', 20000],
  ])('%s → %i ppm', (t, v) => expect(parseInterestText(t)).toEqual({ ok: true, value: v }));
  it('0% is equivalent to no interest', () => expect(parseInterestText('0% ao mês')).toEqual({ ok: true, value: null }));
  it.each(['12% ao ano', '12% a.a.', '1% anual'])('%s: period not supported', (t) =>
    expect(parseInterestText(t)).toEqual({ ok: false, error: 'period_not_supported' }));
  it.each(['', 'muito', '2%', 'abc% ao mês', '2,12345% ao mês'])('%j is invalid', (t) =>
    expect(parseInterestText(t)).toEqual({ ok: false, error: 'invalid' }));
});
