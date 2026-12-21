/**
 * Prices from spec §6, in THOUSANDTHS of a micro-US$ per token (integers, no floating point):
 * US$ 0.10 per MTok = 0.10 micro-US$ per token = 100 thousandths.
 * Haiku 5.5 applies to prompts up to 100K tokens.
 */
export const PRICES = {
  verifiedAt: '2026-12-17',
  models: {
    'claude-haiku-5-5': { input: 100, output: 500, writeCache: 125, readingCache: 10 },
    'claude-sonnet-5-5': { input: 2000, output: 10000, writeCache: 2500, readingCache: 100 },
  },
} as const;

export type AiModel = keyof typeof PRICES.models;
