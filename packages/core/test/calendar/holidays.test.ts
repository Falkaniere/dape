import { describe, expect, it } from 'vitest';
import { civilDate } from '../../src/types/brands';
import { nationalBankHolidays, pascoa } from '../../src/calendar/holidays';

describe('pascoa', () => {
  it('2026', () => expect(pascoa(2026)).toBe('2026-04-05'));
  it('2027', () => expect(pascoa(2027)).toBe('2027-03-28'));
  it('2028', () => expect(pascoa(2028)).toBe('2028-04-16'));
});

describe('nationalBankHolidays', () => {
  const f = nationalBankHolidays(2027);
  it.each(['2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27', '2027-11-20', '2027-01-01', '2027-04-21', '2027-12-25'])(
    'contém %s',
    (s) => expect(f.has(civilDate(s))).toBe(true),
  );
  it('has 13 dates (12 holidays, Carnival on 2 days)', () => expect(f.size).toBe(13));
  it('does not contain a regular day', () => expect(f.has(civilDate('2027-03-10'))).toBe(false));
});
