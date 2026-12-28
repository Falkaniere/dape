import type { Ppm } from '../types/brands';

/** 25000 → "2,5% ao mês", the same text `parseInterestText` reads. */
export function formatRate(rate: Ppm): string {
  const integer = Math.floor(rate / 10_000);
  const fraction = String(rate % 10_000).padStart(4, '0').replace(/0+$/, '');
  return `${fraction === '' ? integer : `${integer},${fraction}`}% ao mês`;
}
