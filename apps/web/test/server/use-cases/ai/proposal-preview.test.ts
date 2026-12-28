import { describe, expect, it } from 'vitest';
import { OUTLOOK_MONTHS, paceEstimates } from '@dape/core';
import { buildProposalPreview } from '@/server/use-cases/ai/proposal-preview';
import type { ProposalData } from '@/server/validation/transaction-input';
import { TODAY, nowSnapshot, reais } from '../../../fixtures/now-snapshot';

const groceries: ProposalData = {
  type: 'expense', amount: 8490, totalAmount: 8490, description: 'Mercado', date: TODAY, paymentMethodId: 'card', paymentMethodType: 'card', destinationId: null,
  installments: 1, interestPpm: null, category: 'mercado', reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'chat',
  kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null,
};
const context = { snapshot: nowSnapshot, today: TODAY, estimates: paceEstimates(nowSnapshot, TODAY, OUTLOOK_MONTHS), ceilings: new Map([['mercado', reais(1100)]]) };
const preview = (over: Partial<ProposalData> = {}) => buildProposalPreview({ ...groceries, ...over }, context);

describe('buildProposalPreview', () => {
  it('the groceries of the brief: statement, what fits afterwards and the ceiling of the category', () => {
    expect(preview()).toMatchObject({ dueAt: '2027-02-05', fits: { before: reais(323), after: reais(238.1) }, overCeiling: [{ category: 'mercado', amount: reais(164.9) }] });
  });
  it('the payment of a bill already counted changes nothing', () => {
    expect(preview({ linkId: 'b1', linkType: 'bill' })).toMatchObject({ fits: null, overCeiling: [] });
  });
  it('without amount, date or a known account there is nothing to say, nor for income', () => {
    for (const over of [{ amount: null }, { date: null }, { paymentMethodId: null }, { paymentMethodId: 'gone' }, { type: 'income' as const }]) expect(preview(over)).toBeNull();
  });
});
