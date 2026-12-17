import { describe, expect, it } from 'vitest';
import { lerValorBR } from '../../src/dinheiro/ler-valor-br.js';

const okCom = (n: number) => ({ ok: true, valor: n });
const erroCom = (e: string) => ({ ok: false, erro: e });

describe('lerValorBR', () => {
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
  ])('lê %s como %i centavos', (entrada, esperado) => {
    expect(lerValorBR(entrada)).toEqual(okCom(esperado));
  });

  it.each(['uns 80', 'mais ou menos 80', 'cerca de 80', 'quase 100', 'aproximadamente 50', '~80', 'umas 30'])(
    '%s é impreciso',
    (entrada) => expect(lerValorBR(entrada)).toEqual(erroCom('impreciso')),
  );

  it.each(['84.90', '84.9'])('%s é ambíguo', (entrada) => expect(lerValorBR(entrada)).toEqual(erroCom('ambiguo')));

  it.each(['84,999', '84.9.0', '-50', '+50', '0', '0,00', 'abc', '', '   ', 'mil', 'R$', '84,', '1,2,3', '1 800', '12.34.567'])(
    '%j é inválido',
    (entrada) => expect(lerValorBR(entrada)).toEqual(erroCom('invalido')),
  );

  it('recusa valor fora do intervalo seguro', () => {
    expect(lerValorBR('999999999999999999')).toEqual(erroCom('invalido'));
  });
});
