import { describe, expect, it } from 'vitest';
import { ClockSaoPaulo } from '@/server/infra/clock-sao-paulo';

const clockAt = (iso: string) => new ClockSaoPaulo(() => new Date(iso));

describe('ClockSaoPaulo', () => {
  it('02:30 UTC on 2027-01-01 is still 2026-12-31 in São Paulo', () => {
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
    expect(new ClockSaoPaulo().today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
