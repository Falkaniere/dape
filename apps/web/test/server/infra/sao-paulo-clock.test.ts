import { describe, expect, it } from 'vitest';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';

const clockAt = (iso: string) => new SaoPauloClock(() => new Date(iso));

describe('RelogioSaoPaulo', () => {
  it('02:30 UTC on 01/01/2027 is still 31/12/2026 in São Paulo', () => {
    expect(clockAt('2027-01-01T02:30:00Z').today()).toBe('2026-12-31');
  });
  it('03:00 UTC is already the next day in São Paulo (UTC−3)', () => {
    expect(clockAt('2027-01-01T03:00:00Z').today()).toBe('2027-01-01');
  });
  it('noon UTC stays on the same day', () => {
    expect(clockAt('2027-06-15T12:00:00Z').today()).toBe('2027-06-15');
  });
  it('now() returns the source\'s instant', () => {
    expect(clockAt('2027-06-15T12:00:00Z').now().toISOString()).toBe('2027-06-15T12:00:00.000Z');
  });
  it('the default clock returns a valid civil date', () => {
    expect(new SaoPauloClock().today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
