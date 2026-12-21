import { describe, expect, it } from 'vitest';
import { civilDate } from '../../src/types/brands';
import { formatBrDate } from '../../src/calendar/format-date-br';
import { canonicalNumbers } from '../../src/ai/canonical-numbers';

describe('formatBrDate', () => {
  it('dd/mm/aaaa', () => expect(formatBrDate(civilDate('2027-02-10'))).toBe('10/02/2027'));
  it('is read back by the numbers verifier', () => {
    const today = civilDate('2027-01-05');
    expect(canonicalNumbers(formatBrDate(civilDate('2027-02-10')), today)).toEqual([{ type: 'date', date: '2027-02-10' }]);
  });
});
