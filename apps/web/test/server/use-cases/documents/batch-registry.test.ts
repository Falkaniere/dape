import { describe, expect, it } from 'vitest';
import { cents, civilDate, referenceMonth } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { answersToReview, offerRegistry } from '@/server/use-cases/documents/batch-registry';
import type { BatchProposal } from '@/server/ports/batches-repository';
import type { ProposalData } from '@/server/validation/transaction-input';

const salary = { id: 'salary', description: 'Salário', type: 'fixed' as const, amount: cents(300000), floor: null, day: 5, referenceMonth: null, start: civilDate('2026-01-01'), end: null };
const february = { id: 'salary', referenceMonth: referenceMonth('2027-02') };
const s: Snapshot = { accounts: [], cards: [], reportedBalances: [], statements: [], transactions: [], installments: [], bills: [], incomes: [salary], receivables: [], debts: [] };
const data: ProposalData = {
  type: 'income', amount: 300000, totalAmount: 300000, description: 'TED', date: '2027-02-05', paymentMethodId: 'a', paymentMethodType: 'account',
  destinationId: null, installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null,
  source: 'spreadsheet', kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null,
};
const line = (id: string, over: Partial<BatchProposal> = {}, d: Partial<ProposalData> = {}): BatchProposal => ({ id, status: 'pending', missingFields: [], hasDuplicateSuspicion: false, data: { ...data, ...d }, ...over });
const offered = (lines: BatchProposal[], context?: Parameters<typeof offerRegistry>[2]) => [...offerRegistry(lines, s, context)].map(([id, m]) => `${id} ${m.id} ${m.referenceMonth}`);

describe('offerRegistry', () => {
  it('offers each month of a registered income to one line only', () => {
    expect(offered([line('p1'), line('p2'), line('p3', {}, { date: '2027-03-05' })])).toEqual(['p1 salary 2027-02', 'p3 salary 2027-03']);
  });
  it('a possible duplicate only takes what the other lines leave', () => {
    expect(offered([line('dup', { hasDuplicateSuspicion: true }), line('p2')])).toEqual(['p2 salary 2027-02']);
    expect(offered([line('dup', { hasDuplicateSuspicion: true })])).toEqual(['dup salary 2027-02']);
  });
  it('a chosen line is asked before the ones left out', () => {
    expect(offered([line('p1'), line('dup', { hasDuplicateSuspicion: true })], { chosen: new Set(['dup']) })).toEqual(['dup salary 2027-02']);
  });
  it('once a line is something else, the next one is asked; the first keeps its question and answer', () => {
    expect(offered([line('p1'), line('p2')], { answers: new Map([['p1', 'apart']]) })).toEqual(['p1 salary 2027-02', 'p2 salary 2027-02']);
  });
  it('the line the user said it is keeps it, wherever it is', () => {
    expect(offered([line('p1'), line('p2')], { answers: new Map([['p2', february]]) })).toEqual(['p2 salary 2027-02']);
  });
  it('a line that is nothing registered has no question', () => {
    expect(offered([line('p1', {}, { amount: 100, totalAmount: 100 })])).toEqual([]);
  });
});

describe('answersToReview', () => {
  const lines = [line('p1'), line('p2'), line('p3', {}, { amount: 100, totalAmount: 100 })];
  it('nothing to review when every question was answered', () => {
    expect(answersToReview(lines, s, new Map([['p1', 'apart'], ['p2', 'apart']]))).toBe(false);
    expect(answersToReview(lines, s, new Map([['p1', february]]))).toBe(false);
  });
  it('a question without an answer, an answer that no longer fits and one month given twice', () => {
    expect(answersToReview(lines, s, new Map())).toBe(true);
    expect(answersToReview(lines, s, new Map([['p1', 'apart']]))).toBe(true);
    expect(answersToReview(lines, s, new Map([['p1', { ...february, id: 'gone' }]]))).toBe(true);
    expect(answersToReview(lines, s, new Map([['p1', february], ['p2', february]]))).toBe(true);
  });
});
