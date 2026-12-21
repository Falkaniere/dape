import { describe, expect, it, vi } from 'vitest';
import { dateCivil } from '@dape/core';
import { fixUsage, withUsageControl, reserveUsage, verifyConsent, TERMS_VERSION } from '@/server/use-cases/ai/usage-control';
import type { UsageDependencies } from '@/server/use-cases/ai/usage-control';
import type { Tx } from '@/server/ports/executor-transactional';

const TX = {} as Tx;
const detail = { route: 'chat', model: 'claude-haiku-5-5', tokensInput: 1000, tokensOutput: 400, tokensCacheWrite: 0, tokensCacheReading: 2000 };

function build(about: { consent?: boolean; reserve?: boolean } = {}) {
  const calls: unknown[][] = [];
  const dep: UsageDependencies = {
    clock: { today: () => dateCivil('2027-03-17'), now: () => new Date() },
    usage: {
      consentCurrent: async (_t, v) => (calls.push(['consent', v]), about.consent ?? true),
      acceptConsent: async () => undefined, revokeConsent: async () => undefined,
      reserve: async (_t, month, cost) => (calls.push(['reserve', month, cost]), about.reserve ?? true),
      fix: async (_t, month, r, real, usage) => void calls.push(['fix', month, r, real, usage.model]),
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
    expect(r).toEqual({ ok: false, reason: 'without_consent' });
    expect(call).not.toHaveBeenCalled();
    expect(m.calls.some((c) => c[0] === 'reserve')).toBe(false);
  });

  it('limit exceeded: refuses in code and zero AI calls', async () => {
    const m = build({ reserve: false });
    const call = vi.fn();
    expect(await withUsageControl(m.dep, TX, 500, call, detail)).toEqual({ ok: false, reason: 'month_limit' });
    expect(call).not.toHaveBeenCalled();
  });

  it('the reservation month is the first day of today\'s month', async () => {
    const m = build();
    await reserveUsage(m.dep, TX, 800);
    expect(m.calls).toContainEqual(['reserve', '2027-03-01', 800]);
  });

  it('the settlement records the real cost and releases the difference from the reservation', async () => {
    const m = build();
    const r = await withUsageControl(m.dep, TX, 800, async () => ({ value: 'response', costRealMicrousd: 320, detail }), detail);
    expect(r).toEqual({ ok: true, value: 'response' });
    expect(m.calls).toContainEqual(['fix', '2027-03-01', 800, 320, 'claude-haiku-5-5']);
  });

  it('if the call fails, the whole reservation is released (real cost 0) and the error goes up', async () => {
    const m = build();
    await expect(withUsageControl(m.dep, TX, 800, async () => { throw new Error('timeout'); }, detail)).rejects.toThrow('timeout');
    expect(m.calls).toContainEqual(['fix', '2027-03-01', 800, 0, 'claude-haiku-5-5']);
  });

  it('fixUsage passes the values on', async () => {
    const m = build();
    await fixUsage(m.dep, TX, 100, 40, detail);
    expect(m.calls).toContainEqual(['fix', '2027-03-01', 100, 40, 'claude-haiku-5-5']);
  });
});
