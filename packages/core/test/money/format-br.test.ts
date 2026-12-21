import { describe, expect, it } from 'vitest';
import { cents } from '../../src/types/brands';
import { formatBrl } from '../../src/money/format-br';

describe('formatBrl', () => {
  it('milhar e centavos', () => expect(formatBrl(cents(123456))).toBe('R$ 1.234,56'));
  it('less than one real', () => expect(formatBrl(cents(50))).toBe('R$ 0,50'));
  it('zero', () => expect(formatBrl(cents(0))).toBe('R$ 0,00'));
  it('negativo usa U+2212', () => expect(formatBrl(cents(-8490))).toBe('\u2212R$ 84,90'));
  it('millions', () => expect(formatBrl(cents(123456789))).toBe('R$ 1.234.567,89'));
});
