import { describe, expect, it } from 'vitest';
import { simulatePurchase } from '@/server/ai/tools/simulate-purchase';
import { TX, readOnlyDependencies, golden02 } from './support';

const input = (over: Record<string, unknown> = {}) => ({
  amount_text: '1.200', installments_text: '6x', interest_text: null, payment_method_id: 'cart', date_text: null, ...over,
});

describe('simulate_purchase', () => {
  it('compares before and after and writes NOTHING (spy repository without writes)', async () => {
    const { dep, calls } = readOnlyDependencies(golden02.snapshot, golden02.today);
    const r = await simulatePurchase(dep, TX, input());
    expect(r.error).toBe(false);
    const body = JSON.parse(r.content) as { summary: string; missing: unknown[] };
    expect(body.missing).toEqual([]);
    expect(body.summary).toMatch(/Hoje|Com essa compra/);
    expect(calls.writes).toBe(0);
    expect(calls.readings).toBe(1);
  });

  it('hands the comparison to the app apart from the text the AI reads', async () => {
    const { dep } = readOnlyDependencies(golden02.snapshot, golden02.today);
    const r = await simulatePurchase(dep, TX, input());
    expect(r.simulation).toMatchObject({ exitBefore: expect.anything() });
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

  it('input with an extra key is refused', async () => {
    const { dep } = readOnlyDependencies(golden02.snapshot, golden02.today);
    expect((await simulatePurchase(dep, TX, { ...input(), other: 1 })).error).toBe(true);
  });
});
