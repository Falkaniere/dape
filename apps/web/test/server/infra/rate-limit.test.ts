import { describe, expect, it } from 'vitest';
import { WindowSliding, messagesCreateLimit, MESSAGES_BY_MINUTE } from '@/server/infra/rate-limit';
import type { Tx } from '@/server/ports/executor-transactional';

const claims = (sub: string) => ({ sub, role: 'authenticated' as const });

describe('WindowSliding', () => {
  it('accepts 10 and blocks the 11th within a minute; releases when the window passes', () => {
    const j = new WindowSliding(10);
    for (let i = 0; i < 10; i++) expect(j.tryValue('u1', i * 1000)).toBe(true);
    expect(j.tryValue('u1', 10_000)).toBe(false);
    expect(j.tryValue('u1', 59_999)).toBe(false);
    expect(j.tryValue('u1', 60_000)).toBe(true); // the oldest (t=0) left the window
  });

  it('blocked attempts do not take a spot; users are independent', () => {
    const j = new WindowSliding(1);
    expect(j.tryValue('a', 0)).toBe(true);
    expect(j.tryValue('a', 1)).toBe(false);
    expect(j.tryValue('a', 2)).toBe(false);
    expect(j.tryValue('b', 3)).toBe(true);
    expect(j.tryValue('a', 60_000)).toBe(true);
  });
});

describe('messagesCreateLimit', () => {
  const build = (inBank: number) => {
    let now = 0;
    const limit = messagesCreateLimit({
      executor: { withUserTransaction: async (_c, fn) => fn({} as Tx) },
      usage: { usesInLastMinute: async () => inBank },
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

  it('holds across instances: 10 calls already recorded in usage_ai in the last minute block', async () => {
    expect(await build(10).limit.allow(claims('u1'))).toBe(false);
    expect(await build(9).limit.allow(claims('u1'))).toBe(true);
  });
});
