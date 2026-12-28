import { describe, expect, it } from 'vitest';
import { fullMonth, monthFrom, shortMonth } from '@/components/months';

describe('month names for the screen', () => {
  it('shortMonth gives the 3 letters in Portuguese', () => {
    expect(shortMonth('2027-01' as never)).toBe('Jan');
    expect(shortMonth('2027-09' as never)).toBe('Set');
    expect(shortMonth('2027-12' as never)).toBe('Dez');
  });
  it('fullMonth gives the name with a capital initial, without the year', () => {
    expect(fullMonth('2027-03' as never)).toBe('Março');
    expect(fullMonth('2028-05' as never)).toBe('Maio');
  });
  it('monthFrom only tells the year when it is another one', () => {
    expect(monthFrom('2027-05' as never, '2027-07' as never)).toBe('julho');
    expect(monthFrom('2027-05' as never, '2028-03' as never)).toBe('março de 2028');
  });
});
