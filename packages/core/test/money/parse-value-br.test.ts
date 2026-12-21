import { describe, expect, it } from 'vitest';
import { parseValueBR } from '../../src/money/parse-value-br';

const okWith = (n: number) => ({ ok: true, value: n });
const errorWith = (e: string) => ({ ok: false, error: e });

describe('parseValueBR', () => {
  it.each([
    ['84,90', 8490],
    ['R$ 84,90', 8490],
    ['R$84,9', 8490],
    ['1.800', 180000],
    ['R$ 1.800', 180000],
    ['1800', 180000],
    ['1,8 mil', 180000],
    ['1.234,56', 123456],
    ['0,5', 50],
    ['2 mil', 200000],
    ['  84,90  ', 8490],
    ['1.234.567,89', 123456789],
  ])('lê %s como %i centavos', (input, expected) => {
    expect(parseValueBR(input)).toEqual(okWith(expected));
  });

  it.each(['uns 80', 'mais ou menos 80', 'cerca de 80', 'quase 100', 'aproximadamente 50', '~80', 'umas 30'])(
    '%s é impreciso',
    (input) => expect(parseValueBR(input)).toEqual(errorWith('imprecise')),
  );

  it.each(['84.90', '84.9'])('%s is ambiguous', (input) => expect(parseValueBR(input)).toEqual(errorWith('ambiguous')));

  it.each(['84,999', '84.9.0', '-50', '+50', '0', '0,00', 'abc', '', '   ', 'thousand', 'R$', '84,', '1,2,3', '1 800', '12.34.567'])(
    '%j is invalid',
    (input) => expect(parseValueBR(input)).toEqual(errorWith('invalid')),
  );

  it('refuses a value outside the safe range', () => {
    expect(parseValueBR('999999999999999999')).toEqual(errorWith('invalid'));
  });
});
