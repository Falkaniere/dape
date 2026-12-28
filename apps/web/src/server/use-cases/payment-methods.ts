import type { Snapshot } from '@dape/core';

/** What a new transaction can be paid with: the active cards, then the accounts. */
export function paymentMethodsOf(s: Snapshot): { id: string; name: string; type: 'card' | 'account' }[] {
  return [
    ...s.cards.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name, type: 'card' as const })),
    ...s.accounts.map((a) => ({ id: a.id, name: a.name, type: 'account' as const })),
  ];
}
