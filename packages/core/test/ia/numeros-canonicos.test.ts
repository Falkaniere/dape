import { describe, expect, it } from 'vitest';
import { centavos, competencia, dataCivil, ppm } from '../../src/tipos/marcas.js';
import { mesmoNumero, numerosCanonicos } from '../../src/ia/numeros-canonicos.js';
import type { NumeroCanonico } from '../../src/ia/numeros-canonicos.js';

const hoje = dataCivil('2027-01-05');
const valor = (n: number): NumeroCanonico => ({ tipo: 'valor', centavos: centavos(n) });
const inteiro = (n: number): NumeroCanonico => ({ tipo: 'inteiro', n });
const tem = (lista: NumeroCanonico[], n: NumeroCanonico) => lista.some((x) => mesmoNumero(x, n));

describe('numerosCanonicos', () => {
  it('"mercado 84,90" contém um valor 8490', () => {
    expect(numerosCanonicos('mercado 84,90', hoje)).toEqual([valor(8490)]);
  });
  it('R$ 84,90 e 84,90 são o mesmo número', () => {
    const a = numerosCanonicos('R$ 84,90', hoje)[0] as NumeroCanonico;
    const b = numerosCanonicos('84,90', hoje)[0] as NumeroCanonico;
    expect(mesmoNumero(a, b)).toBe(true);
  });
  it('"sobram R$ 1.300" gera valor 130000', () => {
    expect(numerosCanonicos('sobram R$ 1.300', hoje)).toEqual([valor(130000)]);
  });
  it('"10x" gera inteiro 10', () => expect(numerosCanonicos('tv em 10x', hoje)).toEqual([inteiro(10)]));
  it('"10 vezes" e "10 parcelas" também', () => {
    expect(numerosCanonicos('10 vezes', hoje)).toEqual([inteiro(10)]);
    expect(numerosCanonicos('10 parcelas', hoje)).toEqual([inteiro(10)]);
  });
  it('"2%" gera percentual 20000 ppm e "14,5%" gera 145000', () => {
    expect(numerosCanonicos('2% ao mês', hoje)).toEqual([{ tipo: 'percentual', ppm: ppm(20000) }]);
    expect(numerosCanonicos('juros de 14,5%', hoje)).toEqual([{ tipo: 'percentual', ppm: ppm(145000) }]);
  });
  it('"12/03" gera data; "12/03/2026" também', () => {
    expect(numerosCanonicos('dia 12/03', hoje)).toContainEqual({ tipo: 'data', data: '2026-03-12' });
    expect(numerosCanonicos('em 12/03/2026', hoje)).toEqual([{ tipo: 'data', data: '2026-03-12' }]);
  });
  it('"maio de 2027" e "maio/2027" geram competência (sem virar inteiro)', () => {
    expect(numerosCanonicos('você sai em maio de 2027', hoje)).toEqual([{ tipo: 'competencia', c: '2027-05' }]);
    expect(numerosCanonicos('maio/2027', hoje)).toEqual([{ tipo: 'competencia', c: competencia('2027-05') }]);
    expect(numerosCanonicos('Março de 2027', hoje)).toEqual([{ tipo: 'competencia', c: '2027-03' }]);
  });
  it('número solto gera inteiro e valor (n × 100)', () => {
    const r = numerosCanonicos('uns 80 reais', hoje);
    expect(r).toEqual(expect.arrayContaining([inteiro(80), valor(8000)]));
  });
  it('"1,8 mil" gera valor 180000', () => expect(tem(numerosCanonicos('mais ou menos 1,8 mil', hoje), valor(180000))).toBe(true));
  it('valor sem decimais com ponto de milhar: "4.500" → 450000 e inteiro 4500', () => {
    const r = numerosCanonicos('ganho 4.500', hoje);
    expect(r).toEqual(expect.arrayContaining([valor(450000), inteiro(4500)]));
  });
  it('R$ 0,00 é o valor zero', () => expect(numerosCanonicos('sobra R$ 0,00', hoje)).toEqual([valor(0)]));
  it('o sinal é ignorado (módulo do valor)', () => expect(numerosCanonicos('falta −R$ 1.090,00', hoje)).toEqual([valor(109000)]));
  it('números dentro de nomes são lidos: "Itaú 360" → 360', () => {
    expect(tem(numerosCanonicos('Itaú 360', hoje), inteiro(360))).toBe(true);
  });
  it('pontuação final não vira parte do número', () => {
    expect(numerosCanonicos('Custou R$ 84,90.', hoje)).toEqual([valor(8490)]);
  });
  it('texto sem número devolve lista vazia', () => expect(numerosCanonicos('oi, tudo bem?', hoje)).toEqual([]));
});

describe('mesmoNumero', () => {
  it('inteiro n equivale a valor n×100 (e só isso)', () => {
    expect(mesmoNumero(inteiro(1300), valor(130000))).toBe(true);
    expect(mesmoNumero(valor(130000), inteiro(1300))).toBe(true);
    expect(mesmoNumero(inteiro(1300), valor(130001))).toBe(false);
  });
  it('tipos diferentes não se confundem', () => {
    expect(mesmoNumero({ tipo: 'percentual', ppm: ppm(20000) }, inteiro(2))).toBe(false);
    expect(mesmoNumero({ tipo: 'data', data: dataCivil('2027-01-05') }, inteiro(2027))).toBe(false);
  });
});
