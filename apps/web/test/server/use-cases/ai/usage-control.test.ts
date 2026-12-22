import { describe, expect, it, vi } from 'vitest';
import { civilDate } from '@dape/core';
import { settleUsage, withUsageControl, reserveUsage, verifyConsent, TERMS_VERSION } from '@/server/use-cases/ai/usage-control';
import type { UsageDependencies } from '@/server/use-cases/ai/usage-control';
import { fakeBilling } from '../../../support/entitlement';
import type { Tx } from '@/server/ports/db-transaction-executor';

const TX = {} as Tx;
const detail = { route: 'chat', model: 'claude-haiku-5-5', tokensInput: 1000, tokensOutput: 400, tokensCacheWrite: 0, tokensCacheRead: 2000 };

function build(over: { consent?: boolean; reserve?: boolean } = {}) {
  const calls: unknown[][] = [];
  const dep: UsageDependencies = {
    clock: { today: () => civilDate('2027-03-17'), now: () => new Date() },
    usage: {
      currentConsent: async (_t, v) => (calls.push(['consent', v]), over.consent ?? true),
      acceptConsent: async () => undefined, revokeConsent: async () => undefined,
      reserve: async (_t, month, cost) => (calls.push(['reserve', month, cost]), over.reserve ?? true),
      settle: async (_t, month, r, real, usage) => void calls.push(['settle', month, r, real, usage.model]),
    },
  };
  return { dep, calls };
}

describe('AI usage control', () => {
  it('checks the terms at the current version', async () => {
    const m = build();
    expect(await verifyConsent(m.dep, TX)).toBe(true);
    expect(m.calls[0]).toEqual(['consent', TERMS_VERSION]);
  });

  it('without consent: refuses, does not reserve and the AI is NOT called', async () => {
    const m = build({ consent: false });
    const call = vi.fn();
    const r = await withUsageControl(m.dep, TX, 500, call, detail);
    expect(r).toEqual({ ok: false, reason: 'no_consent' });
    expect(call).not.toHaveBeenCalled();
    expect(m.calls.some((c) => c[0] === 'reserve')).toBe(false);
  });

  it('limit exceeded: refuses in code and zero AI calls', async () => {
    const m = build({ reserve: false });
    const call = vi.fn();
    expect(await withUsageControl(m.dep, TX, 500, call, detail)).toEqual({ ok: false, reason: 'monthly_limit' });
    expect(call).not.toHaveBeenCalled();
  });

  it('the reservation month is the first day of today\'s month', async () => {
    const m = build();
    await reserveUsage(m.dep, TX, 800);
    expect(m.calls).toContainEqual(['reserve', '2027-03-01', 800]);
  });

  it('settlement records the real cost and releases the difference of the reservation', async () => {
    const m = build();
    const r = await withUsageControl(m.dep, TX, 800, async () => ({ amount: 'response', costRealMicrousd: 320, detail }), detail);
    expect(r).toEqual({ ok: true, value: 'response' });
    expect(m.calls).toContainEqual(['settle', '2027-03-01', 800, 320, 'claude-haiku-5-5']);
  });

  it('if the call fails, the whole reservation is released (real cost 0) and the error propagates', async () => {
    const m = build();
    await expect(withUsageControl(m.dep, TX, 800, async () => { throw new Error('timeout'); }, detail)).rejects.toThrow('timeout');
    expect(m.calls).toContainEqual(['settle', '2027-03-01', 800, 0, 'claude-haiku-5-5']);
  });

  it('settleUsage passes the values through', async () => {
    const m = build();
    await settleUsage(m.dep, TX, 100, 40, detail);
    expect(m.calls).toContainEqual(['settle', '2027-03-01', 100, 40, 'claude-haiku-5-5']);
  });

  it('with billing on, the cap is the plan\'s and not the preference', async () => {
    const m = build();
    const b = fakeBilling();
    expect(await reserveUsage({ ...m.dep, billing: b.billing }, TX, 800)).toEqual({ ok: true, reserved: 800 });
    expect(b.calls).toEqual(['cost 2027-03-01 800']);
    expect(m.calls.some((c) => c[0] === 'reserve')).toBe(false);
  });

  it('read-only: refuses before consent and reserves nothing', async () => {
    const m = build({ consent: false });
    const b = fakeBilling({ entitlement: { access: 'read_only' } });
    expect(await reserveUsage({ ...m.dep, billing: b.billing }, TX, 800)).toEqual({ ok: false, reason: 'trial_ended' });
    expect(b.calls).toEqual([]);
  });

  it('plan cap exceeded is the monthly limit', async () => {
    const b = fakeBilling({ aiCost: false });
    expect(await reserveUsage({ ...build().dep, billing: b.billing }, TX, 800)).toEqual({ ok: false, reason: 'monthly_limit' });
  });
});
