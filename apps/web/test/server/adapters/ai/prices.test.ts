import { describe, expect, it } from 'vitest';
import { PRICES } from '../../../../src/server/adapters/ai/prices';

describe('PRECOS', () => {
  it('records the verification date and the spec §6 prices (in thousandths of a micro-US$ per token)', () => {
    expect(PRICES.verifiedAt).toBe('2026-12-17');
    expect(PRICES.models['claude-haiku-5-5']).toEqual({ input: 100, output: 500, writeCache: 125, readingCache: 10 });
    expect(PRICES.models['claude-sonnet-5-5']).toEqual({ input: 2000, output: 10000, writeCache: 2500, readingCache: 100 });
  });
});
