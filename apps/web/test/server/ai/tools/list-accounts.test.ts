import { describe, expect, it } from 'vitest';
import { cents, referenceMonthOf } from '@dape/core';
import { listAccounts } from '@/server/ai/tools/list-accounts';
import { TX, readOnlyDependencies, golden02 } from './support';

describe('list_accounts', () => {
  const { dep } = readOnlyDependencies(golden02.snapshot, golden02.today);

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

  it('a bill comes with the due day of this month', async () => {
    const bill = { id: 'b', description: 'Aluguel', amount: cents(1), recurrence: 'monthly' as const, dueDay: 5, dueMonth: null, start: golden02.today, end: null, changes: [{ from: referenceMonthOf(golden02.today), amount: cents(1), dueDay: 9 }] };
    const changed = readOnlyDependencies({ ...golden02.snapshot, bills: [bill] }, golden02.today).dep;
    expect(JSON.parse((await listAccounts(changed, TX, { type: 'bills' })).content)).toMatchObject({ bills: [{ id: 'b', due_day: 9 }] });
  });

  it('filters by type', async () => {
    const r = await listAccounts(dep, TX, { type: 'cards' });
    expect(Object.keys(JSON.parse(r.content) as object)).toEqual(['cards']);
  });

  it('invalid input comes back as an error with an instruction', async () => {
    const r = await listAccounts(dep, TX, { type: 'everything' });
    expect(r).toMatchObject({ error: true });
    expect(r.content).toMatch(/Revise os campos/);
  });
});
