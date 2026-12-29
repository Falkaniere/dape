import { describe, expect, it } from 'vitest';
import { payersOf } from '@/components/first-run/payers';

describe('payersOf', () => {
  it('leaves the reserve out, unless there is nothing else', () => {
    const reserve = { id: 'r', inCash: false };
    const checking = { id: 'c', inCash: true };
    expect(payersOf([reserve, checking])).toEqual([checking]);
    expect(payersOf([reserve])).toEqual([reserve]);
  });
});
