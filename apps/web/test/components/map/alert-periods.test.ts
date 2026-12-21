import { describe, expect, it } from 'vitest';
import type { Step } from '@dape/core';
import { alertPeriods, periodInWords } from '@/components/map/alert-periods';

const step = (referenceMonth: string, ...alerts: string[]) => ({ referenceMonth, alerts }) as unknown as Step;

describe('alertPeriods', () => {
  it('groups by type, in order of appearance', () => {
    expect(alertPeriods([step('2027-01', 'negative_cash', 'grows_debt'), step('2027-02', 'negative_cash')])).toEqual([
      { type: 'negative_cash', months: ['2027-01', '2027-02'] }, { type: 'grows_debt', months: ['2027-01'] },
    ]);
  });
});

describe('periodInWords', () => {
  it('one month', () => expect(periodInWords(['2027-03'] as never)).toBe('Em março de 2027'));
  it('consecutive months of the same year say the year once', () => expect(periodInWords(['2027-01', '2027-02', '2027-03'] as never)).toBe('De janeiro a março de 2027'));
  it('consecutive months across years', () => expect(periodInWords(['2027-12', '2028-01'] as never)).toBe('De dezembro de 2027 a janeiro de 2028'));
  it('months with gaps are counted, not shown as a range', () => expect(periodInWords(['2027-01', '2027-03', '2028-02'] as never)).toBe('Em 3 meses entre janeiro de 2027 e fevereiro de 2028'));
});
