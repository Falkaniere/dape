import { describe, expect, it } from 'vitest';
import {
  ZERO,
  centavos,
  competencia,
  dataCivil,
  multiplicar,
  ppm,
  somar,
  subtrair,
} from '../../src/tipos/marcas.js';

describe('centavos', () => {
  it('aceita inteiro seguro', () => expect(centavos(8490)).toBe(8490));
  it('aceita negativo (saldos)', () => expect(centavos(-5)).toBe(-5));
  it('recusa fração', () => expect(() => centavos(84.9)).toThrow());
  it('recusa 2^53', () => expect(() => centavos(2 ** 53)).toThrow());
  it('recusa NaN', () => expect(() => centavos(Number.NaN)).toThrow());
});

describe('ppm', () => {
  it('aceita inteiro >= 0', () => expect(ppm(145000)).toBe(145000));
  it('recusa negativo', () => expect(() => ppm(-1)).toThrow());
  it('recusa fração', () => expect(() => ppm(1.5)).toThrow());
});

describe('dataCivil', () => {
  it('aceita bissexto', () => expect(dataCivil('2028-02-29')).toBe('2028-02-29'));
  it('recusa 29/02 em ano comum', () => expect(() => dataCivil('2027-02-29')).toThrow());
  it('recusa formato sem zero', () => expect(() => dataCivil('2027-2-1')).toThrow());
  it('recusa dia 30 de fevereiro', () => expect(() => dataCivil('2027-02-30')).toThrow());
  it('recusa mês 13', () => expect(() => dataCivil('2027-13-01')).toThrow());
});

describe('competencia', () => {
  it('aceita YYYY-MM', () => expect(competencia('2026-12')).toBe('2026-12'));
  it('recusa mês 13', () => expect(() => competencia('2027-13')).toThrow());
  it('recusa mês 00', () => expect(() => competencia('2027-00')).toThrow());
  it('recusa formato errado', () => expect(() => competencia('2027-1')).toThrow());
});

describe('aritmética de Centavos', () => {
  it('somar', () => expect(somar(centavos(100), centavos(250), centavos(-50))).toBe(300));
  it('somar vazio é ZERO', () => expect(somar()).toBe(ZERO));
  it('somar fora do intervalo seguro lança', () => {
    expect(() => somar(centavos(Number.MAX_SAFE_INTEGER), centavos(1))).toThrow();
  });
  it('subtrair', () => expect(subtrair(centavos(100), centavos(250))).toBe(-150));
  it('multiplicar por inteiro', () => expect(multiplicar(centavos(310), 9)).toBe(2790));
  it('multiplicar por fração lança', () => expect(() => multiplicar(centavos(310), 1.5)).toThrow());
});
