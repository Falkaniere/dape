import { cents } from '@dape/core';
import type { Cents, ReferenceMonth } from '@dape/core';
import { shortBrl } from '../money';
import { monthName } from '../now/wording';

export interface Draft {
  /** Written in the field; only the user sends it. */
  text: string;
  note: string;
}

/** The question Agora offers above the ceiling. Built here, so no amount travels in the address. */
export function coverDraft(left: Cents | null, dueMonth: ReferenceMonth | null): Draft | null {
  if (left === null || left >= 0 || dueMonth === null) return null;
  const excess = shortBrl(cents(-left));
  return {
    text: `Como cubro ${excess} em ${monthName(dueMonth)}?`,
    note: `A fatura passou ${excess} do teto. A pergunta já está escrita: envie assim ou mude antes.`,
  };
}
