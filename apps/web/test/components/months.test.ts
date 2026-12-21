import { describe, expect, it } from 'vitest';
import { monthFull, monthShort } from '@/components/months';

describe('month names for the screen', () => {
  it('monthShort gives the 3 letters in Portuguese', () => {
    expect(monthShort('2027-01' as never)).toBe('Jan');
    expect(monthShort('2027-09' as never)).toBe('Set');
    expect(monthShort('2027-12' as never)).toBe('Dez');
  });
  it('monthFull gives the name with a capital initial, without the year', () => {
    expect(monthFull('2027-03' as never)).toBe('Março');
    expect(monthFull('2028-05' as never)).toBe('Maio');
  });
});
