import { describe, expect, it } from 'vitest';
import { calculateCostMicroUsd } from '../../../../src/server/adapters/ai/cost';

describe('calculateCostMicroUsd', () => {
  it('Haiku: 1000 in + 400 out + 2000 cache_read = 320 micro-US$', () => {
    const cost = calculateCostMicroUsd('claude-haiku-5-5', {
      input_tokens: 1000,
      output_tokens: 400,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 2000,
    });
    expect(cost).toBe(320);
  });

  it('Sonnet: adds cache write (2.50) and read (0.10)', () => {
    const cost = calculateCostMicroUsd('claude-sonnet-5-5', {
      input_tokens: 1000,
      output_tokens: 100,
      cache_creation_input_tokens: 2000,
      cache_read_input_tokens: 1000,
    });
    // 1000×2 + 100×10 + 2000×2,5 + 1000×0,1 = 2000 + 1000 + 5000 + 100
    expect(cost).toBe(8100);
  });

  it('null cache fields count as zero', () => {
    const cost = calculateCostMicroUsd('claude-haiku-5-5', {
      input_tokens: 10,
      output_tokens: 0,
      cache_creation_input_tokens: null,
      cache_read_input_tokens: null,
    });
    expect(cost).toBe(1);
  });

  it('rounds half up into integer micro-US$', () => {
    // 5 cache_read tokens on Haiku = 5 × 0.01 = 0.05 → 0 ; 50 × 0.01 = 0.5 → 1
    const base = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0 };
    expect(calculateCostMicroUsd('claude-haiku-5-5', { ...base, cache_read_input_tokens: 5 })).toBe(0);
    expect(calculateCostMicroUsd('claude-haiku-5-5', { ...base, cache_read_input_tokens: 50 })).toBe(1);
  });

  it('a model without a registered price is an explicit error', () => {
    expect(() =>
      calculateCostMicroUsd('modelo-x' as never, {
        input_tokens: 1,
        output_tokens: 1,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
      }),
    ).toThrow(/without a registered price/);
  });
});
