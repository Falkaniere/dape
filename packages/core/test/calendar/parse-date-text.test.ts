import { describe, expect, it } from 'vitest';
import { civilDate } from '../../src/types/brands';
import { parseDateText } from '../../src/calendar/parse-date-text';

const today = civilDate('2027-01-05');
const read = (t: string, p: 'past' | 'future' = 'past', h = today) => parseDateText(t, h, p);
const ok = (s: string) => ({ ok: true, value: s });

describe('lerDataTexto (hoje = 2027-01-05)', () => {
  it('hoje / ontem / anteontem / amanhã', () => {
    expect(read('hoje')).toEqual(ok('2027-01-05'));
    expect(read('ontem')).toEqual(ok('2027-01-04'));
    expect(read('anteontem')).toEqual(ok('2027-01-03'));
    expect(read('amanhã')).toEqual(ok('2027-01-06'));
    expect(read('Amanha')).toEqual(ok('2027-01-06'));
  });
  it('dd/mm in the past: nearest previous occurrence', () => {
    expect(read('28/12')).toEqual(ok('2026-12-28'));
    expect(read('10/01')).toEqual(ok('2026-01-10'));
  });
  it('dd/mm in the future', () => expect(read('10/01', 'future')).toEqual(ok('2027-01-10')));
  it('counts today in both directions', () => {
    expect(read('05/01')).toEqual(ok('2027-01-05'));
    expect(read('05/01', 'future')).toEqual(ok('2027-01-05'));
  });
  it('dd/mm/aa e dd/mm/aaaa', () => {
    expect(read('15/03/26')).toEqual(ok('2026-03-15'));
    expect(read('15/03/2025')).toEqual(ok('2025-03-15'));
  });
  it('dia d', () => {
    expect(read('dia 3')).toEqual(ok('2027-01-03'));
    expect(read('dia 3', 'future')).toEqual(ok('2027-02-03'));
    expect(read('dia 20')).toEqual(ok('2026-12-20'));
  });
  it('day 31 skips months without that day', () => {
    expect(read('dia 31', 'past', civilDate('2027-03-05'))).toEqual(ok('2027-01-31'));
  });
  it('29/02 without a year finds the last leap year', () => {
    expect(read('29/02')).toEqual(ok('2024-02-29'));
    expect(read('29/02', 'future')).toEqual(ok('2028-02-29'));
  });
  it('nonexistent dates are invalid', () => {
    expect(read('31/02')).toEqual({ ok: false, error: 'invalid' });
    expect(read('29/02/2027')).toEqual({ ok: false, error: 'invalid' });
    expect(read('32/01')).toEqual({ ok: false, error: 'invalid' });
    expect(read('10/13')).toEqual({ ok: false, error: 'invalid' });
    expect(read('dia 0')).toEqual({ ok: false, error: 'invalid' });
    expect(read('dia 32')).toEqual({ ok: false, error: 'invalid' });
  });
  it('free text is invalid (the app asks)', () => {
    expect(read('semana passada')).toEqual({ ok: false, error: 'invalid' });
    expect(read('')).toEqual({ ok: false, error: 'invalid' });
  });
  it('a bare number is ambiguous', () => expect(read('3')).toEqual({ ok: false, error: 'ambiguous' }));
});
