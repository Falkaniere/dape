import { describe, expect, it } from 'vitest';
import { formatRate } from '../../src/interest/format-rate';
import { parseInterestText } from '../../src/interest/parse-interest-text';
import { ppm } from '../../src/types/brands';

describe('formatRate', () => {
  it.each([[25_000, '2,5% ao mês'], [150_000, '15% ao mês'], [123, '0,0123% ao mês'], [0, '0% ao mês']])('%i → %s', (rate, text) => {
    expect(formatRate(ppm(rate))).toBe(text);
  });
  it('is read back as the same rate', () => {
    expect(parseInterestText(formatRate(ppm(14_500)))).toEqual({ ok: true, value: 14_500 });
  });
});
