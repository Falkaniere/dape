import { expect, it } from 'vitest';
import { monthsNamed } from '../../src/ai/months-named';

it('finds the months written by name, whatever the case, and not words that contain one', () => {
  expect(monthsNamed('Acaba em Fevereiro e volta em marco, não em julho de 2027.')).toEqual(['fevereiro', 'março', 'julho']);
  expect(monthsNamed('Os maiores gastos do mês')).toEqual([]);
});
