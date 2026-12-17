import { describe, expect, it } from 'vitest';
import { ArmazenamentoSupabase } from '@/server/adaptadores/storage/armazenamento-supabase';

describe('ArmazenamentoSupabase', () => {
  it('envia para o bucket documentos com o JWT do usuário e a chave pública', async () => {
    const chamadas: { url: string; init: RequestInit }[] = [];
    const buscar = (async (url: string, init: RequestInit) => (chamadas.push({ url, init }), new Response('{}', { status: 200 }))) as unknown as typeof fetch;
    await new ArmazenamentoSupabase('https://proj.supabase.co', 'pub', buscar).enviar('jwt-usuario', 'u1/d1', new Uint8Array([1]), 'image/jpeg');
    expect(chamadas[0]?.url).toBe('https://proj.supabase.co/storage/v1/object/documentos/u1/d1');
    expect(chamadas[0]?.init.headers).toMatchObject({ Authorization: 'Bearer jwt-usuario', apikey: 'pub', 'Content-Type': 'image/jpeg', 'x-upsert': 'false' });
  });

  it('baixa do endpoint autenticado com o JWT do usuário', async () => {
    const chamadas: { url: string; init: RequestInit }[] = [];
    const buscar = (async (url: string, init: RequestInit) => (chamadas.push({ url, init }), new Response(new Uint8Array([7, 8]), { status: 200 }))) as unknown as typeof fetch;
    const bytes = await new ArmazenamentoSupabase('https://proj.supabase.co', 'pub', buscar).baixar('jwt', 'u1/d1');
    expect([...bytes]).toEqual([7, 8]);
    expect(chamadas[0]?.url).toBe('https://proj.supabase.co/storage/v1/object/authenticated/documentos/u1/d1');
    expect(chamadas[0]?.init.headers).toMatchObject({ Authorization: 'Bearer jwt', apikey: 'pub' });
    const ruim = (async () => new Response('x', { status: 404 })) as unknown as typeof fetch;
    await expect(new ArmazenamentoSupabase('https://p', 'k', ruim).baixar('t', 'c')).rejects.toThrow('storage_404');
  });

  it('erro do storage vira exceção sem vazar o corpo', async () => {
    const buscar = (async () => new Response('segredo', { status: 403 })) as unknown as typeof fetch;
    const erro = await new ArmazenamentoSupabase('https://p', 'k', buscar).enviar('t', 'c', new Uint8Array(), 'x').catch((e: Error) => e);
    expect((erro as Error).message).toBe('storage_403');
  });
});
