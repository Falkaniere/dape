import { describe, expect, it } from 'vitest';
import { ServiceRoleStorage } from '@/server/privileged/storage-service-role';
import { readServiceRoleConfig } from '@/server/privileged/client-service-role';
import { cronAuthorized } from '@/server/http/cron-secret';

describe('readServiceRoleConfig', () => {
  it('reads URL and key; without the key it is an error (without printing values)', () => {
    expect(readServiceRoleConfig({ SUPABASE_URL: 'https://p', SUPABASE_SERVICE_ROLE_KEY: 'k' })).toEqual({ url: 'https://p', key: 'k' });
    expect(() => readServiceRoleConfig({ SUPABASE_URL: 'https://p' })).toThrow(/missing/);
    expect(() => readServiceRoleConfig({ SUPABASE_URL: 'https://p' })).not.toThrow(/https/);
  });
});

describe('ArmazenamentoServiceRole', () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const find = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(url.includes('/list/') ? JSON.stringify([{ name: 'd1' }, { name: 'd2' }]) : '[]', { status: 200 });
  }) as unknown as typeof fetch;
  const storage = new ServiceRoleStorage({ url: 'https://p', key: 'SERVICO' }, find);

  it('deletes paths with DELETE and the service key', async () => {
    await storage.deleteValue(['u1/d1']);
    expect(calls.at(-1)).toMatchObject({ url: 'https://p/storage/v1/object/documents', init: { method: 'DELETE', body: JSON.stringify({ prefixes: ['u1/d1'] }) } });
    expect(calls.at(-1)?.init.headers).toMatchObject({ Authorization: 'Bearer SERVICO' });
  });

  it('deletePrefix lists and deletes everything under the prefix', async () => {
    await storage.deletePrefix('u1');
    expect(JSON.parse(calls.at(-1)?.init.body as string)).toEqual({ prefixes: ['u1/d1', 'u1/d2'] });
  });

  it('an empty list makes no request', async () => {
    const before = calls.length;
    await storage.deleteValue([]);
    expect(calls).toHaveLength(before);
  });

  it('an HTTP error becomes an exception without the body', async () => {
    const bad = new ServiceRoleStorage({ url: 'https://p', key: 'k' }, (async () => new Response('x', { status: 500 })) as unknown as typeof fetch);
    await expect(bad.deleteValue(['a'])).rejects.toThrow('storage_500');
  });
});

describe('cronAuthorized', () => {
  const secret = 'segredo-bem-comprido-123';
  it('accepts only the exact Bearer of CRON_SECRET', () => {
    expect(cronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
    expect(cronAuthorized('Bearer outro-segredo-comprido', secret)).toBe(false);
    expect(cronAuthorized(null, secret)).toBe(false);
    expect(cronAuthorized(secret, secret)).toBe(false);
  });
  it('with no secret configured (or too short) denies everything', () => {
    expect(cronAuthorized('Bearer ', undefined)).toBe(false);
    expect(cronAuthorized('Bearer curto', 'curto')).toBe(false);
  });
});
