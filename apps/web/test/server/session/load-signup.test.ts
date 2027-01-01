import { expect, it, vi } from 'vitest';
const isInviteOnly = vi.hoisted(() => vi.fn());
vi.mock('@/server/waitlist-composition', () => ({
  signupDependencies: () => ({ executor: { withVisitorDbTransaction: (fn: (tx: unknown) => unknown) => fn('tx') }, signup: { isInviteOnly } }),
}));
import { loadInviteOnly } from '@/server/session/load-signup';

it.each([true, false])('reads the switch (%s)', async (closed) => {
  isInviteOnly.mockResolvedValueOnce(closed);
  expect(await loadInviteOnly()).toBe(closed);
});
it('when the database does not answer, the screen does not promise an account', async () => {
  isInviteOnly.mockRejectedValueOnce(new Error('offline'));
  expect(await loadInviteOnly()).toBe(true);
});
