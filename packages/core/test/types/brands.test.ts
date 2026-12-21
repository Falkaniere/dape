import { describe, expect, it } from 'vitest';
import {
  ZERO,
  cents,
  referenceMonth,
  civilDate,
  multiply,
  ppm,
  add,
  subtract,
} from '../../src/types/brands';

describe('centavos', () => {
  it('aceita inteiro seguro', () => expect(cents(8490)).toBe(8490));
  it('aceita negativo (saldos)', () => expect(cents(-5)).toBe(-5));
  it('refuses a fraction', () => expect(() => cents(84.9)).toThrow());
  it('recusa 2^53', () => expect(() => cents(2 ** 53)).toThrow());
  it('recusa NaN', () => expect(() => cents(Number.NaN)).toThrow());
});

describe('ppm', () => {
  it('aceita inteiro >= 0', () => expect(ppm(145000)).toBe(145000));
  it('recusa negativo', () => expect(() => ppm(-1)).toThrow());
  it('refuses a fraction', () => expect(() => ppm(1.5)).toThrow());
});

describe('civilDate', () => {
  it('aceita bissexto', () => expect(civilDate('2028-02-29')).toBe('2028-02-29'));
  it('refuses 29/02 in a common year', () => expect(() => civilDate('2027-02-29')).toThrow());
  it('refuses a format without a zero', () => expect(() => civilDate('2027-2-1')).toThrow());
  it('refuses 30 February', () => expect(() => civilDate('2027-02-30')).toThrow());
  it('refuses month 13', () => expect(() => civilDate('2027-13-01')).toThrow());
});

describe('referenceMonth', () => {
  it('aceita YYYY-MM', () => expect(referenceMonth('2026-12')).toBe('2026-12'));
  it('refuses month 13', () => expect(() => referenceMonth('2027-13')).toThrow());
  it('refuses month 00', () => expect(() => referenceMonth('2027-00')).toThrow());
  it('recusa formato errado', () => expect(() => referenceMonth('2027-1')).toThrow());
});

describe('Cents arithmetic', () => {
  it('add', () => expect(add(cents(100), cents(250), cents(-50))).toBe(300));
  it('adding nothing is ZERO', () => expect(add()).toBe(ZERO));
  it('adding outside the safe range throws', () => {
    expect(() => add(cents(Number.MAX_SAFE_INTEGER), cents(1))).toThrow();
  });
  it('subtract', () => expect(subtract(cents(100), cents(250))).toBe(-150));
  it('multiply by an integer', () => expect(multiply(cents(310), 9)).toBe(2790));
  it('multiply by a fraction throws', () => expect(() => multiply(cents(310), 1.5)).toThrow());
});
