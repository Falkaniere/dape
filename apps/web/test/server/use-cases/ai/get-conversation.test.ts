import { describe, expect, it } from 'vitest';
import { getConversation } from '@/server/use-cases/ai/get-conversation';
import type { Tx } from '@/server/ports/db-transaction-executor';
import { TODAY, nowSnapshot, reais } from '../../../fixtures/now-snapshot';
import { golden02 } from '../../ai/tools/support';

const data = {
  type: 'expense', amount: 8490, totalAmount: 8490, description: 'Mercado', date: '2027-03-01', paymentMethodId: 'cc', paymentMethodType: 'account', destinationId: null,
  installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'chat',
  kind: 'transaction', transactionProposalId: null, documentInstallment: null,
};

describe('getConversation', () => {
  it('links each card to the message that originated it and lists the payment methods', async () => {
    const r = await getConversation(
      {
        snapshot: { load: async () => ({ snapshot: golden02.snapshot, dataVersion: 1 }) },
        ceilings: { load: async () => [{ category: 'Pet', amount: null }] },
        clock: { today: () => golden02.today, now: () => new Date() },
        conversations: {
          currentConversation: async () => 'c1',
          add: async () => undefined,
          last: async () => [{ id: 'm1', role: 'user', text: 'mercado 84,90' }, { id: 'm2', role: 'assistant', text: 'Anotei.' }],
          messagesProposals: async () => [{ id: 'p1', messageId: 'm1', status: 'pending', data, missingFields: [], transactionId: null }],
        },
      },
      {} as Tx,
      'new',
    );
    expect(r.messages[0]?.cards).toHaveLength(1);
    expect(r.messages[0]?.cards[0]).toMatchObject({ amount: 'R$ 84,90', paymentMethod: { name: 'Conta Itaú', type: 'account' }, preview: { dueAt: null } });
    expect(r.messages[1]?.cards).toEqual([]);
    expect(r.categoryOptions.at(-1)).toEqual({ id: 'Pet', label: 'Pet' });
    expect(r.paymentMethods.map((m) => m.id)).toEqual(['cc', 'cart']);
  });

  it('says how much still fits, as in Agora', async () => {
    const conversations = { currentConversation: async () => 'c1', add: async () => undefined, last: async () => [], messagesProposals: async () => [] };
    const r = await getConversation({
      conversations, snapshot: { load: async () => ({ snapshot: nowSnapshot, dataVersion: 1 }) }, ceilings: { load: async () => [] }, clock: { today: () => TODAY, now: () => new Date() },
    }, {} as Tx, 'new');
    expect(r.left).toBe(reais(323));
    expect(r.dueMonth).toBe('2027-02');
  });
});
