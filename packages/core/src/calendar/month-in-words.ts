import { MONTH_NAMES } from '../ai/canonical-numbers';
import type { ReferenceMonth } from '../types/brands';

/** 'maio de 2027'. */
export function monthInWords(c: ReferenceMonth): string {
  return `${MONTH_NAMES[Number(c.slice(5, 7)) - 1] as string} de ${c.slice(0, 4)}`;
}
