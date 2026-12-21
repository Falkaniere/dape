import { describe, expect, it } from 'vitest';
import { SupabaseStorage } from '@/server/adapters/storage/supabase-storage';

describe('ArmazenamentoSupabase', () => {
  it('uploads to the documents bucket with the user\'s JWT and the public key', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const find = (async (url: string, init: RequestInit) => (calls.push({ url, init }), new Response('{}', { status: 200 }))) as unknown as typeof fetch;
    await new SupabaseStorage('https://proj.supabase.co', 'pub', find).send('jwt-usuario', 'u1/d1', new Uint8Array([1]), 'image/jpeg');
    expect(calls[0]?.url).toBe('https://proj.supabase.co/storage/v1/object/documents/u1/d1');
    expect(calls[0]?.init.headers).toMatchObject({ Authorization: 'Bearer jwt-usuario', apikey: 'pub', 'Content-Type': 'image/jpeg', 'x-upsert': 'false' });
  });

  it('downloads from the authenticated endpoint with the user\'s JWT', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const find = (async (url: string, init: RequestInit) => (calls.push({ url, init }), new Response(new Uint8Array([7, 8]), { status: 200 }))) as unknown as typeof fetch;
    const bytes = await new SupabaseStorage('https://proj.supabase.co', 'pub', find).download('jwt', 'u1/d1');
    expect([...bytes]).toEqual([7, 8]);
    expect(calls[0]?.url).toBe('https://proj.supabase.co/storage/v1/object/authenticated/documents/u1/d1');
    expect(calls[0]?.init.headers).toMatchObject({ Authorization: 'Bearer jwt', apikey: 'pub' });
    const bad = (async () => new Response('x', { status: 404 })) as unknown as typeof fetch;
    await expect(new SupabaseStorage('https://p', 'k', bad).download('t', 'c')).rejects.toThrow('storage_404');
  });

  it('a storage error becomes an exception without leaking the body', async () => {
    const find = (async () => new Response('segredo', { status: 403 })) as unknown as typeof fetch;
    const error = await new SupabaseStorage('https://p', 'k', find).send('t', 'c', new Uint8Array(), 'x').catch((e: Error) => e);
    expect((error as Error).message).toBe('storage_403');
  });
});
