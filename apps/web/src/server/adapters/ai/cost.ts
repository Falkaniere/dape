import { PRICES, type AiModel } from './prices';

export type AiUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number | null;
  cache_read_input_tokens: number | null;
};

/** Cost in integer micro-US$ (half-up). Integer arithmetic only. */
export function calculateCostMicroUsd(model: AiModel, usage: AiUsage): number {
  const price = PRICES.models[model];
  if (!price) throw new Error(`model without a registered price: ${String(model)}`);
  const thousandths =
    usage.input_tokens * price.input +
    usage.output_tokens * price.output +
    (usage.cache_creation_input_tokens ?? 0) * price.writeCache +
    (usage.cache_read_input_tokens ?? 0) * price.readingCache;
  return Math.floor((thousandths + 500) / 1000);
}
