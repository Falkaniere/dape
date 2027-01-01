import { cents, civilDate, referenceMonth } from '@dape/core';
import type { BatchView } from '@/server/use-cases/documents/batch-view';
import type { ItemBatch } from '@/server/use-cases/documents/batch-items';

export const reviewItem = (over: Partial<ItemBatch> = {}): ItemBatch => ({
  proposalId: 'p1', status: 'pending', description: 'Supermercado', date: civilDate('2026-12-18'), amount: cents(28760), installment: null, missing: [], duplicate: null, registered: null, category: null, canBeThirdParty: true, checkedByDefault: true, ...over,
});

/** The first lines of docs/redesign/screens/08-document-review.png, with a total R$ 47,00 above them. */
export const reviewBatch = (over: Partial<BatchView> = {}): BatchView => ({
  batchId: 'l1', source: 'pdf', statementMonth: referenceMonth('2026-12'), carried: cents(0), warnings: [],
  documentTotal: cents(54500),
  items: [
    reviewItem(),
    reviewItem({ proposalId: 'p2', description: 'Posto de combustível', date: civilDate('2026-12-20'), amount: cents(15000) }),
    reviewItem({ proposalId: 'p3', description: 'Padaria', date: civilDate('2026-12-22'), amount: cents(1850) }),
    reviewItem({ proposalId: 'p4', description: 'Padaria', date: civilDate('2026-12-22'), amount: cents(1850), duplicate: { type: 'same_document' }, checkedByDefault: false }),
    reviewItem({ proposalId: 'p5', description: 'Farmácia', date: civilDate('2026-12-23'), amount: cents(4190) }),
  ],
  ...over,
});
