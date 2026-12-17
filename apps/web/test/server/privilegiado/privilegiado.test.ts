import { describe, expect, it } from 'vitest';
import { ArmazenamentoServiceRole } from '@/server/privilegiado/armazenamento-service-role';
import { lerConfiguracaoServiceRole } from '@/server/privilegiado/cliente-service-role';
import { cronAutorizado } from '@/server/http/segredo-do-cron';

describe('lerConfiguracaoServiceRole', () => {
  it('lê URL e chave; sem a chave é erro (sem imprimir valores)', () => {
    expect(lerConfiguracaoServiceRole({ SUPABASE_URL: 'https://p', SUPABASE_SERVICE_ROLE_KEY: 'k' })).toEqual({ url: 'https://p', chave: 'k' });
    expect(() => lerConfiguracaoServiceRole({ SUPABASE_URL: 'https://p' })).toThrow(/ausente/);
    expect(() => lerConfiguracaoServiceRole({ SUPABASE_URL: 'https://p' })).not.toThrow(/https/);
  });
});

describe('ArmazenamentoServiceRole', () => {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const buscar = (async (url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    return new Response(url.includes('/list/') ? JSON.stringify([{ name: 'd1' }, { name: 'd2' }]) : '[]', { status: 200 });
  }) as unknown as typeof fetch;
  const armazenamento = new ArmazenamentoServiceRole({ url: 'https://p', chave: 'SERVICO' }, buscar);

  it('apaga caminhos com DELETE e a chave de serviço', async () => {
    await armazenamento.apagar(['u1/d1']);
    expect(chamadas.at(-1)).toMatchObject({ url: 'https://p/storage/v1/object/documentos', init: { method: 'DELETE', body: JSON.stringify({ prefixes: ['u1/d1'] }) } });
    expect(chamadas.at(-1)?.init.headers).toMatchObject({ Authorization: 'Bearer SERVICO' });
  });

  it('apagarPrefixo lista e apaga tudo sob o prefixo', async () => {
    await armazenamento.apagarPrefixo('u1');
    expect(JSON.parse(chamadas.at(-1)?.init.body as string)).toEqual({ prefixes: ['u1/d1', 'u1/d2'] });
  });

  it('lista vazia não faz requisição', async () => {
    const antes = chamadas.length;
    await armazenamento.apagar([]);
    expect(chamadas).toHaveLength(antes);
  });

  it('erro HTTP vira exceção sem corpo', async () => {
    const ruim = new ArmazenamentoServiceRole({ url: 'https://p', chave: 'k' }, (async () => new Response('x', { status: 500 })) as unknown as typeof fetch);
    await expect(ruim.apagar(['a'])).rejects.toThrow('storage_500');
  });
});

describe('cronAutorizado', () => {
  const segredo = 'segredo-bem-comprido-123';
  it('aceita só o Bearer exato do CRON_SECRET', () => {
    expect(cronAutorizado(`Bearer ${segredo}`, segredo)).toBe(true);
    expect(cronAutorizado('Bearer outro-segredo-comprido', segredo)).toBe(false);
    expect(cronAutorizado(null, segredo)).toBe(false);
    expect(cronAutorizado(segredo, segredo)).toBe(false);
  });
  it('sem segredo configurado (ou curto demais) nega tudo', () => {
    expect(cronAutorizado('Bearer ', undefined)).toBe(false);
    expect(cronAutorizado('Bearer curto', 'curto')).toBe(false);
  });
});
