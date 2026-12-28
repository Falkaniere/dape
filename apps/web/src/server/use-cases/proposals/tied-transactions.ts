import type { Snapshot } from '@dape/core';

/**
 * What was recorded on top of a purchase: a refund, or money someone paid back.
 * While it exists the purchase cannot leave, or that record would be lost from sight.
 */
export function tiedTo({ transactions, receivables }: Pick<Snapshot, 'transactions' | 'receivables'>, id: string): 'refund' | 'payback' | null {
  if (transactions.some((t) => t.type === 'reversal' && t.reversedId === id)) return 'refund';
  const owed = new Set(receivables.filter((r) => r.transactionId === id).map((r) => r.id));
  return transactions.some((t) => t.receivableId !== null && owed.has(t.receivableId)) ? 'payback' : null;
}

export const TIED_MESSAGE = 'Essa compra já tem um estorno ou um pagamento anotado. Desfaça primeiro o estorno ou o pagamento.';
