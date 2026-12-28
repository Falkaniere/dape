import { formatBrl } from '@dape/core';
import type { Cents } from '@dape/core';

/** "R$ 323" when there are no cents, "R$ 26,91" when there are: never rounds. */
export function shortBrl(amount: Cents): string {
  return formatBrl(amount).replace(/,00$/, '');
}
