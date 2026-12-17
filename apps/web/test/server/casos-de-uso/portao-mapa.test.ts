import { describe, expect, it } from 'vitest';
import { centavos, dataCivil } from '@dape/core';
import { tratarMapa } from '@/server/casos-de-uso/portao-mapa';
import type { DependenciasDoPortaoDoMapa } from '@/server/casos-de-uso/portao-mapa';
import type { Tx } from '@/server/portas/executor-transacional';

const bom = { authorization: 'Bearer bom', cookies: {} };
const dep = (): DependenciasDoPortaoDoMapa => ({
  executor: { comTransacaoDoUsuario: async (_c, fn) => fn({} as Tx) },
  verificador: { verificar: async (t) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
  snapshot: {
    versaoDados: async () => 7,
    carregar: async () => ({ versaoDados: 7, snapshot: { contas: [], cartoes: [], saldosInformados: [], faturas: [], lancamentos: [], parcelas: [], compromissos: [], rendas: [], aReceber: [], dividas: [] } }),
  },
  preferencias: { carregar: async () => ({ estrategiaSobra: 'avalanche', gastoDiario: centavos(0), dataAlvo: null }), salvar: async () => undefined },
  relogio: { hoje: () => dataCivil('2027-01-05'), agora: () => new Date() },
});
const q = (s = '') => new URLSearchParams(s);

describe('tratarMapa', () => {
  it('sem sessão → 401', async () => {
    expect((await tratarMapa(dep(), { query: q(), credenciais: { authorization: null, cookies: {} }, ifNoneMatch: null })).status).toBe(401);
  });
  it('200 com ETag; o mesmo ETag em If-None-Match → 304 sem corpo', async () => {
    const a = await tratarMapa(dep(), { query: q('gastoDiario=5000'), credenciais: bom, ifNoneMatch: null });
    expect(a.status).toBe(200);
    expect(a.etag).toBeDefined();
    const b = await tratarMapa(dep(), { query: q('gastoDiario=5000'), credenciais: bom, ifNoneMatch: a.etag ?? null });
    expect(b).toEqual({ status: 304, corpo: null, etag: a.etag });
  });
  it('parâmetros inválidos → 422', async () => {
    expect((await tratarMapa(dep(), { query: q('gastoDiario=abc'), credenciais: bom, ifNoneMatch: null })).status).toBe(422);
    expect((await tratarMapa(dep(), { query: q('modo=data&alvo=2027-13'), credenciais: bom, ifNoneMatch: null })).status).toBe(422);
    expect((await tratarMapa(dep(), { query: q('gastoDiario=-5'), credenciais: bom, ifNoneMatch: null })).status).toBe(422);
  });
});
