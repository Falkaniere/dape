import { describe, expect, it } from 'vitest';
import {
  toCents, toCentsOrNull, toReferenceMonth, toReferenceMonthOrNull, toDate, toDateOrNull, toPpmOrNull,
} from '@/server/adapters/db/converters';

describe('database converters', () => {
  it('bigint → Centavos', () => {
    expect(toCents(8490n)).toBe(8490);
    expect(toCents(-5n)).toBe(-5);
  });
  it('refuses bigint outside the safe integer range (never rounds silently)', () => {
    expect(() => toCents(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow();
    expect(() => toCents(BigInt(Number.MIN_SAFE_INTEGER) - 1n)).toThrow();
  });
  it('nulos passam como nulos', () => {
    expect(toCentsOrNull(null)).toBeNull();
    expect(toDateOrNull(null)).toBeNull();
    expect(toReferenceMonthOrNull(null)).toBeNull();
    expect(toPpmOrNull(null)).toBeNull();
  });
  it('present values are converted', () => {
    expect(toCentsOrNull(10n)).toBe(10);
    expect(toDateOrNull('2027-02-28')).toBe('2027-02-28');
    expect(toPpmOrNull(145000)).toBe(145000);
  });
  it('an invalid civil date throws', () => expect(() => toDate('2027-02-30')).toThrow());
  it('a date on day 1 becomes a reference month', () => {
    expect(toReferenceMonth('2027-03-01')).toBe('2027-03');
    expect(toReferenceMonthOrNull('2027-03-01')).toBe('2027-03');
  });
});
