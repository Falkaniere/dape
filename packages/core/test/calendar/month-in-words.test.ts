import { expect, it } from 'vitest';
import { monthInWords } from '../../src/calendar/month-in-words';
import { c } from '../projection/helpers';

it('monthInWords says the month and the year', () => {
  expect(monthInWords(c('2027-05'))).toBe('maio de 2027');
  expect(monthInWords(c('2028-12'))).toBe('dezembro de 2028');
});
