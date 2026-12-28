import { describe, expect, it } from 'vitest';
import { cents } from '@dape/core';
import { shortBrl } from '@/components/money';

describe('shortBrl', () => {
  it('leaves out ",00" and never hides cents that exist', () => {
    expect([32300, 2691, 120000, 0, -40700, -40750, 10].map((n) => shortBrl(cents(n)))).toEqual(
      ['R$ 323', 'R$ 26,91', 'R$ 1.200', 'R$ 0', '−R$ 407', '−R$ 407,50', 'R$ 0,10']);
  });
});
