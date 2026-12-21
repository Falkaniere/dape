import { describe, expect, it } from 'vitest';
import { SlidingWindow, createMessagesLimit, MESSAGES_BY_MINUTE } from '@/server/infra/rate-limit';
import type { Tx } from '@/server/ports/db-transaction-executor';

const claims = (sub: string) => ({ sub, role: 'authenticated' as const });

describe('JanelaDeslizante', () => {
  it('accepts 10 and blocks the 11th within a minute; frees up when the window passes', () => {
    const j = new SlidingWindow(10);
    for (let i = 0; i < 10; i++) expect(j.tryValue('u1', i * 1000)).toBe(true);
    expect(j.tryValue('u1', 10_000)).toBe(false);
    expect(j.tryValue('u1', 59_999)).toBe(false);
    expect(j.tryValue('u1', 60_000)).toBe(true); // the oldest (t=0) left the window
  });

  it('blocked attempts take no slot; users are independent', () => {
    const j = new SlidingWindow(1);
    expect(j.tryValue('a', 0)).toBe(true);
    expect(j.tryValue('a', 1)).toBe(false);
    expect(j.tryValue('a', 2)).toBe(false);
    expect(j.tryValue('b', 3)).toBe(true);
    expect(j.tryValue('a', 60_000)).toBe(true);
  });
});

describe('createMessagesLimit', () => {
  const build = (inDb: number) => {
    let now = 0;
    const limit = createMessagesLimit({
      executor: { withUserDbTransaction: async (_c, fn) => fn({} as Tx) },
      usage: { usagesInLastMinute: async () => inDb },
      nowMs: () => now,
    });
    return { limit, advance: (ms: number) => void (now += ms) };
  };

  it('blocks the 11th message in a minute (in-memory window)', async () => {
    const { limit, advance } = build(0);
    for (let i = 0; i < MESSAGES_BY_MINUTE; i++) {
      expect(await limit.allow(claims('u1'))).toBe(true);
      advance(100);
    }
    expect(await limit.allow(claims('u1'))).toBe(false);
    expect(await limit.allow(claims('u2'))).toBe(true);
  });

  it('holds across instances: 10 calls already recorded in ai_usage in the last minute block', async () => {
    expect(await build(10).limit.allow(claims('u1'))).toBe(false);
    expect(await build(9).limit.allow(claims('u1'))).toBe(true);
  });
});
