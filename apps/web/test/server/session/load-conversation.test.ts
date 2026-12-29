import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ verifyConsent: vi.fn(), getConversation: vi.fn(), transaction: vi.fn() }));
const claims = { sub: 'user-1' };
vi.mock('@/server/session/user-data', () => ({ requireSession: async () => claims }));
vi.mock('@/server/use-cases/ai/usage-control', () => ({ TERMS_VERSION: 'v9', verifyConsent: mocks.verifyConsent }));
vi.mock('@/server/use-cases/ai/get-conversation', () => ({ getConversation: mocks.getConversation }));
vi.mock('@/server/content/read-content', () => ({ readContent: () => 'termo' }));
vi.mock('@/server/chat-composition', () => ({
  chatDependencies: () => ({ chat: { executor: { withUserDbTransaction: mocks.transaction }, usage: {}, conversations: {}, tools: { numbers: {} }, ids: () => 'id' } }),
}));
import { loadConversation } from '@/server/session/load-conversation';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.transaction.mockImplementation(async (_claims: unknown, work: (tx: unknown) => unknown) => work('tx'));
});

it('without the consent, brings the terms and does not touch the conversation', async () => {
  mocks.verifyConsent.mockResolvedValue(false);
  expect(await loadConversation()).toEqual({ consented: false, terms: 'termo', version: 'v9' });
  expect(mocks.getConversation).not.toHaveBeenCalled();
});
it('with it, brings the conversation of the user of the session', async () => {
  mocks.verifyConsent.mockResolvedValue(true);
  mocks.getConversation.mockResolvedValue({ messages: [], left: null });
  expect(await loadConversation()).toEqual({ consented: true, messages: [], left: null });
  expect(mocks.transaction.mock.calls.every(([c]) => c === claims)).toBe(true);
});
