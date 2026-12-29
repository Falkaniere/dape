import { describe, expect, it } from 'vitest';
import { chooseNoCard, declaredNoCard } from '@/server/use-cases/first-run/choose-no-card';

const claims = { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' as const };
const verifier = { verify: async (t: string) => { if (t !== 'good') throw new Error('x'); return claims; } };

describe('chooseNoCard', () => {
  it('without a session → 401 and nothing to remember', async () => {
    expect(await chooseNoCard({ verifier }, { authorization: null, cookies: {} })).toMatchObject({ status: 401, choice: null });
  });
  it('remembers the choice for the user of the session', async () => {
    expect(await chooseNoCard({ verifier }, { authorization: 'Bearer good', cookies: {} })).toEqual({ status: 200, body: { ok: true }, choice: claims.sub });
  });
  it('the choice only counts for who made it', () => {
    expect(declaredNoCard(claims.sub, claims)).toBe(true);
    expect(declaredNoCard('22222222-2222-4222-8222-222222222222', claims)).toBe(false);
    expect(declaredNoCard(undefined, claims)).toBe(false);
  });
});
