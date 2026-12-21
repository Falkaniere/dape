import { describe, expect, it } from 'vitest';
import { getChat } from '@/server/use-cases/ai/get-chat';
import type { Tx } from '@/server/ports/executor-transactional';
import { golden02 } from '../../ai/tools/support';

const data = {
  type: 'expense', value: 8490, valueTotal: 8490, description: 'Mercado', date: '2027-03-01', methodId: 'cc', methodType: 'account', destinationId: null,
  installments: 1, interestPpm: null, category: null, reversesId: null, linkId: null, linkType: null, counterpartyNickname: null, source: 'chat',
  kind: 'entry', entryIdProposal: null, documentInstallment: null,
};

describe('getChat', () => {
  it('links each card to the message that originated it and lists the methods', async () => {
    const r = await getChat(
      {
        snapshot: { load: async () => ({ snapshot: golden02.snapshot, versionData: 1 }) },
        chats: {
          chatCurrent: async () => 'c1',
          add: async () => undefined,
          last: async () => [{ id: 'm1', role: 'user', text: 'mercado 84,90' }, { id: 'm2', role: 'assistant', text: 'Noted.' }],
          messagesProposals: async () => [{ id: 'p1', messageId: 'm1', status: 'pending', data, entryId: null }],
        },
      },
      {} as Tx,
      'new',
    );
    expect(r.messages[0]?.cards).toHaveLength(1);
    expect(r.messages[0]?.cards[0]).toMatchObject({ value: 'R$ 84,90', method: 'Conta Itaú' });
    expect(r.messages[1]?.cards).toEqual([]);
    expect(r.methods.map((m) => m.id)).toEqual(['cc', 'cart']);
  });
});
