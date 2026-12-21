import { describe, expect, it } from 'vitest';
import { dateCivil } from '../../src/types/brands';
import { parseDateText } from '../../src/calendar/parse-date-text';

const today = dateCivil('2027-01-05');
const parse = (t: string, p: 'past' | 'future' = 'past', h = today) => parseDateText(t, h, p);
const ok = (s: string) => ({ ok: true, value: s });

describe('lerDataTexto (hoje = 2027-01-05)', () => {
  it('today / yesterday / the day before yesterday / tomorrow', () => {
    expect(parse('hoje')).toEqual(ok('2027-01-05'));
    expect(parse('ontem')).toEqual(ok('2027-01-04'));
    expect(parse('anteontem')).toEqual(ok('2027-01-03'));
    expect(parse('amanhã')).toEqual(ok('2027-01-06'));
    expect(parse('Amanha')).toEqual(ok('2027-01-06'));
  });
  it('dd/mm in the past: nearest previous occurrence', () => {
    expect(parse('28/12')).toEqual(ok('2026-12-28'));
    expect(parse('10/01')).toEqual(ok('2026-01-10'));
  });
  it('dd/mm no futuro', () => expect(parse('10/01', 'future')).toEqual(ok('2027-01-10')));
  it('counts today in both directions', () => {
    expect(parse('05/01')).toEqual(ok('2027-01-05'));
    expect(parse('05/01', 'future')).toEqual(ok('2027-01-05'));
  });
  it('dd/mm/aa e dd/mm/aaaa', () => {
    expect(parse('15/03/26')).toEqual(ok('2026-03-15'));
    expect(parse('15/03/2025')).toEqual(ok('2025-03-15'));
  });
  it('dia d', () => {
    expect(parse('dia 3')).toEqual(ok('2027-01-03'));
    expect(parse('dia 3', 'future')).toEqual(ok('2027-02-03'));
    expect(parse('dia 20')).toEqual(ok('2026-12-20'));
  });
  it('day 31 skips months without that day', () => {
    expect(parse('dia 31', 'past', dateCivil('2027-03-05'))).toEqual(ok('2027-01-31'));
  });
  it('02/29 without a year finds the last leap year', () => {
    expect(parse('29/02')).toEqual(ok('2024-02-29'));
    expect(parse('29/02', 'future')).toEqual(ok('2028-02-29'));
  });
  it('nonexistent dates are invalid', () => {
    expect(parse('31/02')).toEqual({ ok: false, error: 'invalid' });
    expect(parse('29/02/2027')).toEqual({ ok: false, error: 'invalid' });
    expect(parse('32/01')).toEqual({ ok: false, error: 'invalid' });
    expect(parse('10/13')).toEqual({ ok: false, error: 'invalid' });
    expect(parse('dia 0')).toEqual({ ok: false, error: 'invalid' });
    expect(parse('dia 32')).toEqual({ ok: false, error: 'invalid' });
  });
  it('free text is invalid (the app asks)', () => {
    expect(parse('semana passada')).toEqual({ ok: false, error: 'invalid' });
    expect(parse('')).toEqual({ ok: false, error: 'invalid' });
  });
  it('a bare number is ambiguous', () => expect(parse('3')).toEqual({ ok: false, error: 'ambiguous' }));
});
