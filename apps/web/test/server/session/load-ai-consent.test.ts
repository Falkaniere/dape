import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ currentConsent: vi.fn(), transaction: vi.fn() }));
const claims = { sub: 'user-1' };
vi.mock('@/server/session/user-data', () => ({ requireSession: async () => claims }));
vi.mock('@/server/composition', () => ({
  consentDependencies: () => ({ executor: { withUserDbTransaction: mocks.transaction }, usage: { currentConsent: mocks.currentConsent } }),
}));
import { loadAiConsent } from '@/server/session/load-ai-consent';
import { TERMS_VERSION } from '@/server/use-cases/ai/usage-control';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.transaction.mockImplementation(async (_claims: unknown, work: (tx: unknown) => unknown) => work('tx'));
});

it.each([true, false])('says whether the user of the session accepted the current terms (%s)', async (accepted) => {
  mocks.currentConsent.mockResolvedValue(accepted);
  expect(await loadAiConsent()).toBe(accepted);
  expect(mocks.transaction.mock.calls[0]?.[0]).toBe(claims);
  expect(mocks.currentConsent).toHaveBeenCalledWith('tx', TERMS_VERSION);
});
