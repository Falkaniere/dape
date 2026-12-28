import { expect, it } from 'vitest';
import { monthsNamed, spellMonths } from '../../src/ai/months-named';

it('finds the months written by name, whatever the case, and not words that contain one', () => {
  expect(monthsNamed('Acaba em Fevereiro e volta em março, não em julho de 2027.')).toEqual(['fevereiro', 'março', 'julho']);
  expect(monthsNamed('Os maiores gastos do mês')).toEqual([]);
});
it('spells out abbreviated and numeric months; words that only look like one need a loose reading', () => {
  expect(spellMonths('em jul e 02/2027, dez vezes, dia 15/02/2027', { loose: false })).toBe('em julho e fevereiro de 2027, dez vezes, dia 15/02/2027');
  expect(spellMonths('marco, dez e mês 7', { loose: true })).toBe('março, dezembro e julho');
});
