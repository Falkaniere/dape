import { describe, expect, it } from 'vitest';
import { listAccounts } from '@/server/ai/tools/list-accounts';
import { TX, dependenciesOnlyReading, golden02 } from './support';

describe('list_accounts', () => {
  const { dep } = dependenciesOnlyReading(golden02.snapshot, golden02.today);

  it('returns names and ids of accounts and cards', async () => {
    const r = await listAccounts(dep, TX, { type: 'all' });
    expect(r.error).toBe(false);
    const body = JSON.parse(r.content) as { accounts: { id: string; name: string }[]; cards: { id: string }[] };
    expect(body.accounts[0]).toMatchObject({ id: 'cc', name: 'Conta Itaú' });
    expect(body.cards[0]).toMatchObject({ id: 'cart', name: 'Itaú' });
  });

  it('does not return balances or movement amounts', async () => {
    const r = await listAccounts(dep, TX, { type: 'all' });
    expect(r.content).not.toMatch(/saldo|valor|caixa|posicao/i);
  });

  it('filters by type', async () => {
    const r = await listAccounts(dep, TX, { type: 'cards' });
    expect(Object.keys(JSON.parse(r.content) as object)).toEqual(['cards']);
  });

  it('invalid input comes back as an error with an instruction', async () => {
    const r = await listAccounts(dep, TX, { type: 'everything' } as never);
    expect(r).toMatchObject({ error: true });
    expect(r.content).toMatch(/Revise os campos/);
  });
});
