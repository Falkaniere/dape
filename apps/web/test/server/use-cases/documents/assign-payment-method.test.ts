import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { assignPaymentMethod } from '@/server/use-cases/documents/assign-payment-method';
import { pendingBatch } from '@/server/use-cases/documents/pending-batch';
import { describeProposal } from '@/server/use-cases/documents/batch-items';
import { cardSuggestionOf } from '@/server/ai/extraction/lines-for-proposals';
import type { Extraction } from '@/server/ai/extraction/extraction-schema';
import type { BatchProposal } from '@/server/ports/batches-repository';
import type { ProposalData } from '@/server/validation/transaction-input';

const CARD = 'c0000000-0000-4000-8000-000000000002';
const ACCOUNT = 'a0000000-0000-4000-8000-000000000001';
const today = civilDate('2027-01-05');
const data: ProposalData = {
  type: 'expense', amount: 10000, totalAmount: 10000, description: 'Loja', date: '2026-11-05', paymentMethodId: null, paymentMethodType: null,
  destinationId: null, installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null,
  source: 'pdf', kind: 'transaction', transactionProposalId: null, documentInstallment: { number: 3, total: 10 }, statementMonth: '2027-01',
};
const line: BatchProposal = { id: 'p1', status: 'pending', missingFields: ['paymentMethod'], hasDuplicateSuspicion: false, data };

function build(lines: BatchProposal[] | null, cards = [{ id: CARD, name: 'Visa', closingDay: 3, dueDay: 10, paymentAccountId: 'a', archived: false }], transactions: unknown[] = []) {
  const updates: { id: string; data: ProposalData; missing: string[]; duplicateOf: string | null }[] = [];
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) } as never,
    batches: {
      batchProposals: async () => lines, pendingId: async () => (lines === null ? null : 'b1'),
      updateProposal: async (_t: never, id: string, d: ProposalData, missing: string[], duplicateOf: string | null) => void updates.push({ id, data: d, missing, duplicateOf }),
    } as never,
    snapshot: { load: async () => ({ snapshot: { accounts: [{ id: ACCOUNT, name: 'Conta' }], cards, transactions, installments: [] } as unknown as Snapshot, dataVersion: 1 }) },
  };
  return { dep, updates };
}
const claims = { sub: 'u', role: 'authenticated' as const };

describe('assignPaymentMethod', () => {
  it('puts the lines on the card and expands the installment plan', async () => {
    const { dep, updates } = build([line]);
    const r = await assignPaymentMethod(dep, claims, 'b1', CARD);
    expect(updates[0]).toMatchObject({ id: 'p1', missing: [], data: { paymentMethodId: CARD, paymentMethodType: 'card', installments: 10, amount: 80000, totalAmount: 80000 } });
    expect(r).toMatchObject({ type: 'batch', items: [{ proposalId: 'p1', status: 'pending', checkedByDefault: true, summary: 'R$ 100,00 · parcela 3 de 10 · Loja · 05/11/2026' }] });
  });

  it('leaves other lines and decided proposals alone', async () => {
    const { dep, updates } = build([{ ...line, data: { ...data, type: 'reversal' } }, { ...line, id: 'p2', status: 'confirmed' }]);
    await assignPaymentMethod(dep, claims, 'b1', CARD);
    expect(updates).toEqual([]);
  });

  it('a card that is not the user\'s, or an unknown batch, is not found', async () => {
    expect(await assignPaymentMethod(build([line], []).dep, claims, 'b1', CARD)).toEqual({ type: 'not_found' });
    expect(await assignPaymentMethod(build(null).dep, claims, 'b1', CARD)).toEqual({ type: 'not_found' });
  });
});

describe('assignPaymentMethod duplicates', () => {
  it('leaves unchecked a line that is already recorded on that card', async () => {
    const plain = { ...line, data: { ...data, documentInstallment: null, date: '2026-12-20' } };
    const { dep, updates } = build([plain], undefined, [{ id: 't9', cardId: CARD, accountId: null, totalAmount: 10000, date: '2026-12-20', description: 'Loja', source: 'manual', externalId: null }]);
    const r = await assignPaymentMethod(dep, claims, 'b1', CARD);
    expect(updates[0]?.duplicateOf).toBe('t9');
    expect(r).toMatchObject({ items: [{ checkedByDefault: false, duplicateSuspicions: [expect.any(String)] }] });
  });
});

describe('assignPaymentMethod with an account', () => {
  const plain = { ...data, documentInstallment: null };

  it('takes expenses and income, and drops the card statement month', async () => {
    const { dep, updates } = build([{ ...line, data: plain }, { ...line, id: 'p2', data: { ...plain, type: 'income' } }]);
    const r = await assignPaymentMethod(dep, claims, 'b1', ACCOUNT);
    expect(updates).toHaveLength(2);
    for (const u of updates) expect(u).toMatchObject({ missing: [], data: { paymentMethodId: ACCOUNT, paymentMethodType: 'account', statementMonth: null, installments: 1 } });
    expect(r).toMatchObject({ type: 'batch', items: [{ status: 'pending' }, { status: 'pending' }] });
  });

  it('a card does not take income lines: they keep asking for an account', async () => {
    const { dep, updates } = build([{ ...line, data: { ...plain, type: 'income' } }]);
    const r = await assignPaymentMethod(dep, claims, 'b1', CARD);
    expect(updates).toEqual([]);
    expect(r).toMatchObject({ items: [{ status: 'needs_data' }] });
  });
});

describe('pendingBatch', () => {
  it('rebuilds the review of the batch still waiting for a decision', async () => {
    expect(await pendingBatch(build([line]).dep, claims)).toMatchObject({ batchId: 'b1', items: [{ proposalId: 'p1', status: 'needs_data', checkedByDefault: false }] });
  });

  it('is null when nothing is waiting', async () => {
    expect(await pendingBatch(build(null).dep, claims)).toBeNull();
  });
});

describe('describeProposal', () => {
  it('asks what is missing in Portuguese', () => {
    expect(describeProposal({ ...line, missingFields: ['amount'], data: { ...data, amount: null, totalAmount: null } }).missing).toEqual([{ field: 'amount', question: 'Qual é o valor?' }]);
  });
});

describe('cardSuggestionOf', () => {
  const statement = { document_type: 'card_statement', issuer_text: 'Itaú', closing_text: '03/01/2027', due_date_text: '10/01/2027' } as Extraction;

  it('takes name and days from the statement', () => {
    expect(cardSuggestionOf(statement, today)).toEqual({ name: 'Itaú', closingDay: 3, dueDay: 10 });
  });

  it('leaves what it cannot read blank, and suggests nothing for other documents', () => {
    expect(cardSuggestionOf({ ...statement, issuer_text: null, closing_text: null }, today)).toEqual({ name: '', closingDay: null, dueDay: 10 });
    expect(cardSuggestionOf({ ...statement, document_type: 'receipt' }, today)).toBeNull();
  });
});
