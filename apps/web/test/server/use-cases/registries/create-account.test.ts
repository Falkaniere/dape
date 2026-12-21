import { describe, expect, it } from 'vitest';
import { createAccount } from '@/server/use-cases/registries/create-account';
import { TX, depFalse } from './fakes';

describe('createAccount', () => {
  it('inserts the account with the server-generated id and returns the id', async () => {
    const { dep, lines } = depFalse();
    const id = await createAccount(dep, TX, { idempotencyKey: 'k', type: 'accounts', name: 'Itaú', account: 'checking', entersInCash: true, entersInPosition: true });
    expect(id).toBe('id-1');
    expect(lines).toEqual([{ type: 'accounts', id: 'id-1', name: 'Itaú', account: 'checking', entersInCash: true, entersInPosition: true }]);
  });
});
