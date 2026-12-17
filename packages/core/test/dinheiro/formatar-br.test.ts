import { describe, expect, it } from 'vitest';
import { centavos } from '../../src/tipos/marcas.js';
import { formatarBR } from '../../src/dinheiro/formatar-br.js';

describe('formatarBR', () => {
  it('milhar e centavos', () => expect(formatarBR(centavos(123456))).toBe('R$ 1.234,56'));
  it('menos de um real', () => expect(formatarBR(centavos(50))).toBe('R$ 0,50'));
  it('zero', () => expect(formatarBR(centavos(0))).toBe('R$ 0,00'));
  it('negativo usa U+2212', () => expect(formatarBR(centavos(-8490))).toBe('\u2212R$ 84,90'));
  it('milhões', () => expect(formatarBR(centavos(123456789))).toBe('R$ 1.234.567,89'));
});
