import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import type { ReferenceMonth } from '@dape/core';
import { checkBatch, describeBatch, signedAmount } from '@/server/use-cases/documents/batch-items';
import type { BatchProposal } from '@/server/ports/batches-repository';
import type { ProposalData } from '@/server/validation/transaction-input';

const data: ProposalData = {
  type: 'expense', amount: 1850, totalAmount: 1850, description: 'Padaria', date: '2026-12-22', paymentMethodId: 'card', paymentMethodType: 'card',
  destinationId: null, installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null,
  source: 'pdf', kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: '2026-12',
};
const line = (id: string, over: Partial<BatchProposal> = {}, d: Partial<ProposalData> = {}): BatchProposal => ({
  id, status: 'pending', missingFields: [], hasDuplicateSuspicion: false, data: { ...data, ...d }, ...over,
});

describe('describeBatch', () => {
  it('a complete line starts checked, with its own fields', () => {
    expect(describeBatch([line('p1')])).toEqual([{
      proposalId: 'p1', status: 'pending', description: 'Padaria', date: '2026-12-22', amount: 1850, installment: null, missing: [], duplicate: null, registered: null, category: null, canBeThirdParty: true, checkedByDefault: true,
    }]);
  });

  it('carries the category the reading suggested', () => {
    expect(describeBatch([line('p1', {}, { category: 'mercado' })])[0]?.category).toBe('mercado');
  });

  it('a line that may be something registered carries the question and stays checked', () => {
    const match = { kind: 'bill' as const, id: 'b', name: 'Padaria', referenceMonth: '2026-12' as ReferenceMonth, amount: 1850 as never, dueAt: civilDate('2026-12-20') };
    expect(describeBatch([line('p1')], new Map([['p1', match]]))[0]).toMatchObject({
      registered: { kind: 'bill', id: 'b', name: 'Padaria', reference_month: '2026-12', amount: 1850, due_at: '2026-12-20' }, canBeThirdParty: true, checkedByDefault: true,
    });
  });

  it('the second equal line of the document is a possible duplicate and starts unchecked', () => {
    const items = describeBatch([line('p1'), line('p2')]);
    expect(items.map((i) => i.checkedByDefault)).toEqual([true, false]);
    expect(items[1]?.duplicate).toEqual({ type: 'same_document' });
  });

  it('a line already in the app says which one it looks like', () => {
    const similar = { id: 't1', description: 'Pão', date: civilDate('2026-12-21') };
    expect(describeBatch([line('p1', { hasDuplicateSuspicion: true, similar })])[0]).toMatchObject({ duplicate: { type: 'recorded', recordedAs: 't1|', similar: { description: 'Pão', date: '2026-12-21' } }, checkedByDefault: false });
  });

  it('an incomplete line asks in Portuguese and starts unchecked', () => {
    expect(describeBatch([line('p1', { missingFields: ['amount'] }, { amount: null, totalAmount: null })])[0])
      .toMatchObject({ status: 'needs_data', amount: null, missing: [{ field: 'amount', question: 'Qual é o valor?' }], checkedByDefault: false });
  });
});

describe('signedAmount', () => {
  it('is one installment of a plan, and negative for what came back', () => {
    expect(signedAmount({ ...data, installments: 10, amount: 80000, totalAmount: 80000, documentInstallment: { number: 3, total: 10 } })).toBe(10000);
    expect(signedAmount({ ...data, type: 'reversal' })).toBe(-1850);
    expect(signedAmount({ ...data, amount: null, totalAmount: null })).toBeNull();
  });
});

describe('checkBatch', () => {
  const lines = [line('p1'), line('p2', { hasDuplicateSuspicion: true }), line('p3', {}, { amount: 4700, totalAmount: 4700 })];
  it('a line left out because the app already has it is explained; another one is a difference', () => {
    expect(checkBatch({ documentTotal: 8400 as never, carried: 0 as never }, lines, new Set(['p1'])).difference).toBe(4700);
  });
  it('one transaction of the app explains one line, and each installment of a plan its own', () => {
    const similar = { id: 't1', description: 'Uber', date: civilDate('2026-12-21') };
    const twice = [line('p1', { hasDuplicateSuspicion: true, similar }), line('p2', { hasDuplicateSuspicion: true, similar })];
    const check = (l: BatchProposal[]) => checkBatch({ documentTotal: 3700 as never, carried: 0 as never }, l, new Set()).difference;
    expect(check(twice)).toBe(1850);
    expect(check(twice.map((l, i) => ({ ...l, data: { ...data, documentInstallment: { number: i + 1, total: 1 } } })))).toBe(0);
  });
  it('counts what was already confirmed one by one', () => {
    expect(checkBatch({ documentTotal: 8400 as never, carried: 0 as never }, [{ ...lines[0]!, status: 'confirmed' }, lines[1]!, lines[2]!], new Set(['p3'])).difference).toBe(0);
  });
});
