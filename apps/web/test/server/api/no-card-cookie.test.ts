import { describe, expect, it, vi } from 'vitest';
const user = '11111111-1111-4111-8111-111111111111';
const deletion = vi.hoisted(() => ({ status: 200 }));
vi.mock('@/server/composition', () => ({ handlerDependencies: () => ({ verifier: { verify: async (t: string) => { if (t !== 'good') throw new Error('x'); return { sub: user, role: 'authenticated' }; } } }) }));
vi.mock('@/server/privileged/deletion-composition', () => ({ deletionDependencies: () => ({}) }));
vi.mock('@/server/use-cases/profile/account-handler', () => ({ handleDeletion: async () => ({ status: deletion.status, body: {} }) }));
import { POST as chooseNoCard } from '@/app/api/first-run/no-card/route';
import { POST as deleteProfile } from '@/app/api/profile/delete/route';

const request = (token: string) => new Request('http://localhost/x', { method: 'POST', body: '{}', headers: { authorization: `Bearer ${token}` } });

describe('the cookie of who uses no card', () => {
  it('is out of reach of scripts and belongs to the user of the session', async () => {
    const cookie = (await chooseNoCard(request('good'))).headers.get('set-cookie');
    expect(cookie).toContain(`dape-no-card=${user}`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
  });
  it('is not set without a session', async () => {
    const response = await chooseNoCard(request('bad'));
    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toBeNull();
  });
  it('goes away with the account, and only with it', async () => {
    expect((await deleteProfile(request('good'))).headers.get('set-cookie')).toMatch(/dape-no-card=;/);
    deletion.status = 422;
    expect((await deleteProfile(request('good'))).headers.get('set-cookie')).toBeNull();
  });
});
