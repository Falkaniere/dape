import { expect, it, vi } from 'vitest';
import type { Tx } from '@/server/ports/db-transaction-executor';
import { joinWaitlist } from '@/server/use-cases/waitlist/join-waitlist';

function build(allowed = true) {
  const join = vi.fn<(tx: Tx, email: string) => Promise<void>>(async () => undefined);
  return { join, dep: { executor: { withVisitorDbTransaction: async <T,>(fn: (tx: Tx) => Promise<T>) => fn({} as Tx) }, signup: { join }, allow: () => allowed } };
}

it('keeps the e-mail in lower case, without spaces', async () => {
  const { dep, join } = build();
  expect(await joinWaitlist(dep, { body: { email: ' Ana@X.com ', website: '' }, address: '1' })).toEqual({ status: 200, body: { ok: true } });
  expect(join.mock.calls[0]?.[1]).toBe('ana@x.com');
});
it.each([null, {}, { email: 'x' }, { email: 'a@b.co', invited: true }, { email: `${'a'.repeat(260)}@b.co` }])('refuses %j', async (body) => {
  const { dep, join } = build();
  expect((await joinWaitlist(dep, { body, address: '1' })).status).toBe(422);
  expect(join).not.toHaveBeenCalled();
});
it('a robot gets the same answer and is not recorded', async () => {
  const { dep, join } = build();
  expect((await joinWaitlist(dep, { body: { email: 'a@b.co', website: 'http://spam' }, address: '1' })).status).toBe(200);
  expect(join).not.toHaveBeenCalled();
});
it('too many attempts from one address → 429', async () => {
  const { dep, join } = build(false);
  expect((await joinWaitlist(dep, { body: { email: 'a@b.co' }, address: '1' })).status).toBe(429);
  expect(join).not.toHaveBeenCalled();
});
