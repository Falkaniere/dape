import { describe, expect, it } from 'vitest';
import {
  forCents, forCentsOrNull, forPeriod, forPeriodOrNull, forDate, forDateOrNull, forPpmOrNull,
} from '@/server/adapters/db/converters';

describe('database converters', () => {
  it('bigint → Centavos', () => {
    expect(forCents(8490n)).toBe(8490);
    expect(forCents(-5n)).toBe(-5);
  });
  it('refuses bigint outside the safe integer range (never rounds silently)', () => {
    expect(() => forCents(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow();
    expect(() => forCents(BigInt(Number.MIN_SAFE_INTEGER) - 1n)).toThrow();
  });
  it('nulos passam como nulos', () => {
    expect(forCentsOrNull(null)).toBeNull();
    expect(forDateOrNull(null)).toBeNull();
    expect(forPeriodOrNull(null)).toBeNull();
    expect(forPpmOrNull(null)).toBeNull();
  });
  it('present values are converted', () => {
    expect(forCentsOrNull(10n)).toBe(10);
    expect(forDateOrNull('2027-02-28')).toBe('2027-02-28');
    expect(forPpmOrNull(145000)).toBe(145000);
  });
  it('an invalid civil date throws', () => expect(() => forDate('2027-02-30')).toThrow());
  it('a day-1 date becomes a period', () => {
    expect(forPeriod('2027-03-01')).toBe('2027-03');
    expect(forPeriodOrNull('2027-03-01')).toBe('2027-03');
  });
});
