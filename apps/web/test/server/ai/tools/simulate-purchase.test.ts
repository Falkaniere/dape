import { describe, expect, it } from 'vitest';
import { simulatePurchase } from '@/server/ai/tools/simulate-purchase';
import type { Snapshot } from '@dape/core';
import { TODAY, nowSnapshot } from '../../../fixtures/now-snapshot';
import { TX, readOnlyDependencies, golden02 } from './support';

const input = (over: Record<string, unknown> = {}) => ({
  amount_text: '1.200', installments_text: '6x', interest_text: null, payment_method_id: 'cart', date_text: null, ...over,
});

describe('simulate_purchase', () => {
  it('compares the ways of buying, reading once', async () => {
    const { dep, calls } = readOnlyDependencies(golden02.snapshot, golden02.today);
    const r = await simulatePurchase(dep, TX, input());
    expect(r.error).toBe(false);
    const body = JSON.parse(r.content) as { summary: string; missing: unknown[] };
    expect(body.missing).toEqual([]);
    expect(body.summary).toContain('6x de R$ 200, agora');
    expect(body.summary).toContain('À vista no cartão, agora');
    expect(calls.readings).toBe(1);
  });

  it('hands the comparison to the app apart from the text the AI reads', async () => {
    const { dep } = readOnlyDependencies(golden02.snapshot, golden02.today);
    const r = await simulatePurchase(dep, TX, input());
    expect(r.simulation).toMatchObject({ amount: 120_000, paidWith: 'card', said: { nInstallments: 6 }, comparison: { type: 'complete' } });
    expect(Object.keys(JSON.parse(r.content) as object)).toEqual(['summary', 'missing']);
    expect((await simulatePurchase(dep, TX, input({ amount_text: 'uns mil' }))).simulation).toBeUndefined();
  });

  it('an unreadable amount lists what is missing instead of guessing', async () => {
    const { dep } = readOnlyDependencies(golden02.snapshot, golden02.today);
    const body = JSON.parse((await simulatePurchase(dep, TX, input({ amount_text: 'uns mil' }))).content) as { missing: { field: string }[] };
    expect(body.missing.map((f) => f.field)).toContain('amount_text');
  });

  it('a nonexistent id and another user\'s id give exactly the same answer', async () => {
    const { dep } = readOnlyDependencies(golden02.snapshot, golden02.today);
    const a = await simulatePurchase(dep, TX, input({ payment_method_id: 'nao-existe' }));
    const b = await simulatePurchase(dep, TX, input({ payment_method_id: 'f0000000-0000-4000-8000-0000000000ff' }));
    expect(a).toEqual(b);
    expect(JSON.parse(a.content)).toMatchObject({ missing: [{ field: 'payment_method_id' }] });
  });

  const summaryOf = async (over: Record<string, unknown>, snapshot: Snapshot = nowSnapshot) => {
    const r = await simulatePurchase(readOnlyDependencies(snapshot, TODAY).dep, TX, input({ payment_method_id: null, ...over }));
    return { ...(JSON.parse(r.content) as { summary: string; missing: { field: string }[] }), simulation: r.simulation };
  };

  it('without an account or card named, uses the only card; with two, asks', async () => {
    expect((await summaryOf({})).simulation?.paidWith).toBe('card');
    const [first] = nowSnapshot.cards;
    if (!first) throw new Error('no card');
    expect((await summaryOf({}, { ...nowSnapshot, cards: [first, { ...first, id: 'other' }] })).missing.map((m) => m.field)).toEqual(['payment_method_id']);
  });

  it('without installments, 10x is an example of the app and not something the user said', async () => {
    const { summary, simulation } = await summaryOf({ installments_text: null, amount_text: '1.800' });
    expect(simulation?.said).toBeNull();
    expect(summary).toContain('Exemplo: 10x de R$ 180 é sem juros.');
  });

  it('interest said without installments is kept in the example', async () => {
    const { summary } = await summaryOf({ installments_text: '1x', interest_text: '2% ao mês', amount_text: '1.800' });
    expect(summary).toContain('Exemplo: 10x de R$ 200,39, com juros de 2% ao mês.');
    expect(summary).not.toContain('sem juros');
  });

  it('a date that already passed is asked again', async () => {
    expect((await summaryOf({ date_text: '10/01/2027' })).missing.map((m) => m.field)).toEqual(['date_text']);
  });

  it('uses the date the user gave for buying later', async () => {
    expect((await summaryOf({ date_text: '10/09/2027' })).summary).toContain('À vista no cartão em setembro');
  });

  it('money outside the daily balance does not enter the projection, and it says so', async () => {
    const reserve = { ...nowSnapshot, accounts: nowSnapshot.accounts.map((a) => ({ ...a, inCash: false })) };
    const r = await summaryOf({}, reserve);
    expect(r.summary).toContain('fora do saldo do dia a dia');
    expect(r.simulation).toBeUndefined();
  });

  it('with the numbers incomplete, says what to inform', async () => {
    const r = await summaryOf({}, { ...nowSnapshot, reportedBalances: [] });
    expect(r.summary).toContain('O saldo de hoje das suas contas');
    expect(r.simulation).toBeUndefined();
  });

  it('input with an extra key is refused', async () => {
    const { dep } = readOnlyDependencies(golden02.snapshot, golden02.today);
    expect((await simulatePurchase(dep, TX, { ...input(), other: 1 })).error).toBe(true);
  });
});
