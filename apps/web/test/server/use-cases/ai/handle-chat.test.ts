import { describe, expect, it } from 'vitest';
import { handleChat } from '@/server/use-cases/ai/handle-chat';
import type { ChatGateDependencies } from '@/server/use-cases/ai/handle-chat';

function build(authenticated = true, allow = true) {
  const calls: string[] = [];
  const dep = {
    verifier: {
      verify: async () => {
        if (!authenticated) throw new Error('invalid token');
        return { sub: 'u1', role: 'authenticated' as const };
      },
    },
    limit: { allow: async () => allow },
    chat: {
      executor: { withUserTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      usage: {
        clock: { today: () => '2027-03-01', now: () => new Date() },
        usage: { consentCurrent: async () => (calls.push('gate'), false) },
      },
      ids: () => 'id',
    },
  } as unknown as ChatGateDependencies;
  return { dep, calls };
}
const cred = { authorization: 'Bearer token-valido', cookies: {} };

describe('handleChat', () => {
  it('without a session → 401 and nothing happens', async () => {
    const m = build(false);
    expect((await handleChat(m.dep, { body: { text: 'oi' }, credentials: cred })).status).toBe(401);
    expect(m.calls).toEqual([]);
  });

  it('an invalid body (empty, too large, extra field such as user_id) → 422', async () => {
    const m = build();
    for (const body of [{ text: '  ' }, { text: 'a'.repeat(2001) }, { text: 'oi', user_id: 'x' }, null]) {
      expect((await handleChat(m.dep, { body, credentials: cred })).status).toBe(422);
    }
    expect(m.calls).toEqual([]);
  });

  it('messages-per-minute limit exceeded → 429, without going through the AI gate', async () => {
    const m = build(true, false);
    const r = await handleChat(m.dep, { body: { text: 'oi' }, credentials: cred });
    expect(r.status).toBe(429);
    expect(JSON.stringify(r.body)).toContain('10 mensagens por minuto');
    expect(m.calls).toEqual([]);
  });

  it('an AI failure stays 200, with the manual form (without acceptance → gate refusal)', async () => {
    const m = build();
    const r = await handleChat(m.dep, { body: { text: 'mercado 84,90' }, credentials: cred });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ type: 'failure', reason: 'without_consent', form: { description: 'mercado 84,90' } });
  });
});
