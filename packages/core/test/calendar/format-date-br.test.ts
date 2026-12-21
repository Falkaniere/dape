import { describe, expect, it } from 'vitest';
import { dateCivil } from '../../src/types/brands';
import { formatDateBR } from '../../src/calendar/format-date-br';
import { numbersCanonical } from '../../src/ai/numbers-canonical';

describe('formatDateBR', () => {
  it('dd/mm/aaaa', () => expect(formatDateBR(dateCivil('2027-02-10'))).toBe('10/02/2027'));
  it('is read back by the number checker', () => {
    const today = dateCivil('2027-01-05');
    expect(numbersCanonical(formatDateBR(dateCivil('2027-02-10')), today)).toEqual([{ type: 'date', date: '2027-02-10' }]);
  });
});
