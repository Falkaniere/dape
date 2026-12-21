import { describe, expect, it } from 'vitest';
import { proposalCard } from '@/server/use-cases/ai/proposal-card';
import type { ChatProposal } from '@/server/ports/repository-chats';

const data = (about: Record<string, unknown> = {}) => ({
  type: 'expense', value: 8490, valueTotal: 8490, description: 'Mercado', date: '2027-01-05', methodId: 'cc', methodType: 'account', destinationId: null,
  installments: 1, interestPpm: null, category: null, reversesId: null, linkId: null, linkType: null, counterpartyNickname: null, source: 'chat',
  kind: 'entry', entryIdProposal: null, documentInstallment: null, ...about,
});
const proposal = (d: unknown, about: Partial<ChatProposal> = {}): ChatProposal => ({ id: 'p1', messageId: 'm1', status: 'pending', data: d, entryId: null, ...about });
const methods = new Map([['cc', 'Conta Itaú']]);

describe('proposalCard', () => {
  it('draws value, date and method from the saved data', () => {
    expect(proposalCard(proposal(data()), methods)).toMatchObject({ description: 'Mercado', value: 'R$ 84,90', date: '05/01/2027', method: 'Conta Itaú', installments: 1, status: 'pending' });
  });

  it('installments show the total and the installments', () => {
    const c = proposalCard(proposal(data({ value: 18000, valueTotal: 180000, installments: 10 })), methods);
    expect(c).toMatchObject({ value: 'R$ 1.800,00', installments: 10 });
  });

  it('without a value, the card comes without a value (the AI does not fill it in)', () => {
    expect(proposalCard(proposal(data({ value: null, valueTotal: null })), methods)?.value).toBeNull();
  });

  it('unreadable data or receivable do not become a card', () => {
    expect(proposalCard(proposal({ trash: true }), methods)).toBeNull();
    expect(proposalCard(proposal(data({ kind: 'receivable' })), methods)).toBeNull();
  });

  it('meio desconhecido vira null', () => {
    expect(proposalCard(proposal(data({ methodId: 'other' })), methods)?.method).toBeNull();
  });
});
