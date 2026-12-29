import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import { dayAndMonth, dayAndShortMonth, weekdayAndDay, weekdayDayAndMonth } from '@/components/day-wording';

const monday = civilDate('2027-01-25');
describe('day wording', () => {
  it('writes the date the way each part of the screen says it', () => {
    expect(weekdayDayAndMonth(monday)).toBe('segunda, 25 de janeiro');
    expect(dayAndMonth(civilDate('2027-02-05'))).toBe('5 de fevereiro');
    expect(dayAndShortMonth(civilDate('2026-12-18'))).toBe('18 dez');
    expect(weekdayAndDay(monday)).toBe('segunda, 25');
    expect(weekdayAndDay(civilDate('2027-01-15'), 'short')).toBe('sex 15');
  });
});
