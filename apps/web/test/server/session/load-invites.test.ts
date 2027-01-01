import { expect, it, vi } from 'vitest';
const invites = vi.hoisted(() => ({ isAdmin: vi.fn(), list: vi.fn() }));
vi.mock('@/server/session/user-data', () => ({ requireSession: async () => ({ sub: 'u' }) }));
vi.mock('@/server/waitlist-composition', () => ({
  invitesDependencies: () => ({ executor: { withUserDbTransaction: (_c: unknown, fn: (tx: unknown) => unknown) => fn('tx') }, invites }),
}));
import { loadIsAdmin, loadWaitlist } from '@/server/session/load-invites';

it('an admin gets the list', async () => {
  invites.isAdmin.mockResolvedValue(true);
  invites.list.mockResolvedValue([{ email: 'a@b.co' }]);
  expect(await loadIsAdmin()).toBe(true);
  expect(await loadWaitlist()).toEqual([{ email: 'a@b.co' }]);
});
it('anyone else gets nothing, and the list is not read', async () => {
  invites.isAdmin.mockResolvedValue(false);
  invites.list.mockClear();
  expect(await loadWaitlist()).toBeNull();
  expect(invites.list).not.toHaveBeenCalled();
});
