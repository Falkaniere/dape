import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { criarProxy } from '@/proxy';
import { SessaoInvalida } from '@/server/portas/verificador-sessao';

const claims = { sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' as const };
const proxy = criarProxy(() => ({ verificar: async (t) => (t === 'bom' ? claims : Promise.reject(new SessaoInvalida())) }));
const req = (caminho: string, auth?: string) =>
  new NextRequest(`http://localhost${caminho}`, auth ? { headers: { authorization: auth } } : {});

describe('proxy', () => {
  it('sem sessão, página redireciona para /entrar', async () => {
    const r = await proxy(req('/mapa'));
    expect(r.status).toBe(307);
    expect(r.headers.get('location')).toBe('http://localhost/entrar');
  });
  it('sem sessão, API responde 401', async () => {
    expect((await proxy(req('/api/mapa'))).status).toBe(401);
  });
  it('token inválido também é 401', async () => {
    expect((await proxy(req('/api/mapa', 'Bearer ruim'))).status).toBe(401);
  });
  it('com sessão válida, libera', async () => {
    const r = await proxy(req('/api/mapa', 'Bearer bom'));
    expect(r.status).toBe(200);
  });
  it('/entrar é público', async () => {
    expect((await proxy(req('/entrar'))).status).toBe(200);
  });
});
