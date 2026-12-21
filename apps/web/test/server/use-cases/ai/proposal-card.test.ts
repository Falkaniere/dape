import { describe, expect, it } from 'vitest';
import { buildProposalCard } from '@/server/use-cases/ai/proposal-card';
import type { ConversationProposal } from '@/server/ports/conversations-repository';

const data = (over: Record<string, unknown> = {}) => ({
  type: 'expense', amount: 8490, totalAmount: 8490, description: 'Mercado', date: '2027-01-05', paymentMethodId: 'cc', paymentMethodType: 'account', destinationId: null,
  installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'chat',
  kind: 'transaction', transactionProposalId: null, documentInstallment: null, ...over,
});
const proposal = (d: unknown, over: Partial<ConversationProposal> = {}): ConversationProposal => ({ id: 'p1', messageId: 'm1', status: 'pending', data: d, missingFields: [], transactionId: null, ...over });
const paymentMethods = new Map([['cc', 'Conta Itaú']]);

describe('buildProposalCard', () => {
  it('draws amount, date and payment method from the stored data', () => {
    expect(buildProposalCard(proposal(data()), paymentMethods)).toMatchObject({ description: 'Mercado', amount: 'R$ 84,90', date: '05/01/2027', paymentMethod: 'Conta Itaú', installments: 1, status: 'pending' });
  });

  it('installments shows the total and the installments', () => {
    const c = buildProposalCard(proposal(data({ amount: 18000, totalAmount: 180000, installments: 10 })), paymentMethods);
    expect(c).toMatchObject({ amount: 'R$ 1.800,00', installments: 10 });
  });

  it('without an amount, the card comes without an amount (the AI does not fill it)', () => {
    expect(buildProposalCard(proposal(data({ amount: null, totalAmount: null })), paymentMethods)?.amount).toBeNull();
  });

  it('unreadable data or receivables do not become a card', () => {
    expect(buildProposalCard(proposal({ junk: true }), paymentMethods)).toBeNull();
    expect(buildProposalCard(proposal(data({ kind: 'receivables' })), paymentMethods)).toBeNull();
  });

  it('brings the raw fields to correct an expense, with the amount before interest', () => {
    const c = buildProposalCard(proposal(data({ amount: 180000, totalAmount: 200000, installments: 10, interestPpm: 25000, category: 'compras', linkId: 'b1' })), paymentMethods);
    expect(c?.correction).toEqual({
      type: 'expense', amountText: '1.800,00', description: 'Mercado', dateText: '05/01/2027', paymentMethodId: 'cc', installmentsText: '10x',
      interestText: '2,5% ao mês', category: 'compras', linkId: 'b1', nicknameCounterpart: null, unread: [],
    });
  });

  it('a proposal with missing data can still be corrected', () => {
    expect(buildProposalCard(proposal(data({ amount: null, totalAmount: null, date: null, paymentMethodId: null })), paymentMethods)?.correction)
      .toMatchObject({ amountText: '', dateText: '', paymentMethodId: '', installmentsText: '', interestText: '' });
  });

  it('tells the form which optional texts could not be read, so blank is not taken as a default', () => {
    const p = proposal(data({ date: null }), { missingFields: ['date', 'installments', 'amount', 'link'] });
    expect(buildProposalCard(p, paymentMethods)?.correction?.unread).toEqual(['date', 'installments']);
  });

  it('types the form does not have bring no correction', () => {
    expect(buildProposalCard(proposal(data({ type: 'transfer' })), paymentMethods)?.correction).toBeNull();
  });

  it('meio desconhecido vira null', () => {
    expect(buildProposalCard(proposal(data({ paymentMethodId: 'other' })), paymentMethods)?.paymentMethod).toBeNull();
  });
});
