import { describe, expect, it } from 'vitest';
import { cents } from '../../src/types/brands';
import { formatBR } from '../../src/money/format-br';

describe('formatBR', () => {
  it('milhar e centavos', () => expect(formatBR(cents(123456))).toBe('R$ 1.234,56'));
  it('less than one real', () => expect(formatBR(cents(50))).toBe('R$ 0,50'));
  it('zero', () => expect(formatBR(cents(0))).toBe('R$ 0,00'));
  it('negativo usa U+2212', () => expect(formatBR(cents(-8490))).toBe('\u2212R$ 84,90'));
  it('millions', () => expect(formatBR(cents(123456789))).toBe('R$ 1.234.567,89'));
});
