import { describe, expect, it } from 'vitest';
import { StorageServiceRole } from '@/server/privileged/storage-service-role';
import { parseConfigurationServiceRole } from '@/server/privileged/client-service-role';
import { cronAuthorized } from '@/server/http/cron-secret';

describe('parseConfigurationServiceRole', () => {
  it('reads URL and key; without the key it is an error (without printing values)', () => {
    expect(parseConfigurationServiceRole({ SUPABASE_URL: 'https://p', SUPABASE_SERVICE_ROLE_KEY: 'k' })).toEqual({ url: 'https://p', key: 'k' });
    expect(() => parseConfigurationServiceRole({ SUPABASE_URL: 'https://p' })).toThrow(/missing/);
    expect(() => parseConfigurationServiceRole({ SUPABASE_URL: 'https://p' })).not.toThrow(/https/);
  });
});

describe('StorageServiceRole', () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const find = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(url.includes('/list/') ? JSON.stringify([{ name: 'd1' }, { name: 'd2' }]) : '[]', { status: 200 });
  }) as unknown as typeof fetch;
  const storage = new StorageServiceRole({ url: 'https://p', key: 'Service' }, find);

  it('deletes paths with DELETE and the service key', async () => {
    await storage.erase(['u1/d1']);
    expect(calls.at(-1)).toMatchObject({ url: 'https://p/storage/v1/object/documents', init: { method: 'DELETE', body: JSON.stringify({ prefixes: ['u1/d1'] }) } });
    expect(calls.at(-1)?.init.headers).toMatchObject({ Authorization: 'Bearer Service' });
  });

  it('apagarPrefixo lista e apaga tudo sob o prefixo', async () => {
    await storage.erasePrefix('u1');
    expect(JSON.parse(calls.at(-1)?.init.body as string)).toEqual({ prefixes: ['u1/d1', 'u1/d2'] });
  });

  it('an empty list makes no request', async () => {
    const before = calls.length;
    await storage.erase([]);
    expect(calls).toHaveLength(before);
  });

  it('an HTTP error becomes an exception without a body', async () => {
    const bad = new StorageServiceRole({ url: 'https://p', key: 'k' }, (async () => new Response('x', { status: 500 })) as unknown as typeof fetch);
    await expect(bad.erase(['a'])).rejects.toThrow('storage_500');
  });
});

describe('cronAuthorized', () => {
  const secret = 'secret-bem-long-123';
  it('accepts only the exact Bearer of CRON_SECRET', () => {
    expect(cronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
    expect(cronAuthorized('Bearer outro-segredo-comprido', secret)).toBe(false);
    expect(cronAuthorized(null, secret)).toBe(false);
    expect(cronAuthorized(secret, secret)).toBe(false);
  });
  it('without a configured (or too short) secret it denies everything', () => {
    expect(cronAuthorized('Bearer ', undefined)).toBe(false);
    expect(cronAuthorized('Bearer curto', 'short')).toBe(false);
  });
});
