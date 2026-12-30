import { describe, expect, it } from 'vitest';
import { TOUR_HREF, isTouring, tourSteps } from '@/components/tour/steps';

describe('tourSteps', () => {
  it('goes from the main number to the way to record and then to the other tabs', () => {
    expect(tourSteps('statement').map((s) => s.target)).toEqual(['number', 'record', 'spending', 'chat', 'outlook', 'accounts']);
  });
  it.each([
    ['statement', /quanto ainda cabe na fatura/],
    ['month_end', /como o mês termina/],
    ['missing', /falta informar/],
    ['incomplete', /falta informar/],
  ] as const)('with %s, promises only what the screen shows', (answer, text) => {
    expect(tourSteps(answer)[0]?.text).toMatch(text);
  });
});

describe('isTouring', () => {
  it('is true only at the address that opens the tour', () => {
    expect(isTouring(new URL(TOUR_HREF, 'https://x').search)).toBe(true);
    expect(isTouring('')).toBe(false);
    expect(isTouring('?tour=0')).toBe(false);
  });
});
