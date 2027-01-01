import { expect, it, vi } from 'vitest';
import type { Tx } from '@/server/ports/db-transaction-executor';
import { handleInvites } from '@/server/use-cases/waitlist/handle-invites';

const good = { authorization: 'Bearer bom', cookies: {} };
function build(admin = true) {
  const invites = { isAdmin: async () => admin, list: async () => [], invite: vi.fn<(tx: Tx, email: string) => Promise<void>>(async () => undefined), remove: vi.fn<(tx: Tx, email: string) => Promise<void>>(async () => undefined) };
  const dep = {
    invites,
    executor: { withUserDbTransaction: async <T,>(_c: unknown, fn: (tx: Tx) => Promise<T>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
  };
  return { dep, invites };
}

it('without a session → 401', async () => {
  expect((await handleInvites(build().dep, { method: 'POST', body: { email: 'a@b.co' }, credentials: { authorization: null, cookies: {} } })).status).toBe(401);
});
it('who is not an admin does not even learn the route exists', async () => {
  const { dep, invites } = build(false);
  expect((await handleInvites(dep, { method: 'POST', body: { email: 'a@b.co' }, credentials: good })).status).toBe(404);
  expect(invites.invite).not.toHaveBeenCalled();
});
it('POST invites, DELETE removes', async () => {
  const { dep, invites } = build();
  expect((await handleInvites(dep, { method: 'POST', body: { email: 'A@b.co' }, credentials: good })).status).toBe(200);
  expect(invites.invite.mock.calls[0]?.[1]).toBe('a@b.co');
  expect((await handleInvites(dep, { method: 'DELETE', body: { email: 'a@b.co' }, credentials: good })).status).toBe(200);
  expect(invites.remove).toHaveBeenCalledTimes(1);
});
it('a strange e-mail → 422', async () => {
  expect((await handleInvites(build().dep, { method: 'POST', body: { email: 'x' }, credentials: good })).status).toBe(422);
});
