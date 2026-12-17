import { describe, expect, it } from 'vitest';
import { tratarDecisaoDoLote, tratarProcessamento } from '@/server/casos-de-uso/documentos/portao-documentos';
import type { DependenciasDoPortaoDeDocumentos } from '@/server/casos-de-uso/documentos/portao-documentos';

const UUID = 'd1111111-1111-4111-8111-111111111111';
const cred = { authorization: 'Bearer jwt', cookies: {} };

function montar(autenticado = true) {
  const dep = {
    verificador: { verificar: async () => { if (!autenticado) throw new Error('x'); return { sub: 'a1111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    processamento: {
      executor: { comTransacaoDoUsuario: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      documentos: { obter: async () => null },
    },
    decisao: {
      executor: { comTransacaoDoUsuario: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
      lotes: { propostasDoLote: async () => null },
    },
  } as unknown as DependenciasDoPortaoDeDocumentos;
  return dep;
}

describe('tratarProcessamento', () => {
  it('sem sessão → 401; id que não é UUID → 404; meio_id inválido → 422', async () => {
    expect((await tratarProcessamento(montar(false), { documentoId: UUID, corpo: {}, credenciais: cred })).status).toBe(401);
    expect((await tratarProcessamento(montar(), { documentoId: 'abc', corpo: { meio_id: null }, credenciais: cred })).status).toBe(404);
    expect((await tratarProcessamento(montar(), { documentoId: UUID, corpo: { meio_id: 3 }, credenciais: cred })).status).toBe(422);
  });

  it('documento inexistente ou de outro usuário → 404 igual', async () => {
    expect((await tratarProcessamento(montar(), { documentoId: UUID, corpo: { meio_id: null }, credenciais: cred })).status).toBe(404);
  });
});

describe('tratarDecisaoDoLote', () => {
  it('sem sessão → 401; id inválido ou lote inexistente → 404; modo inválido, campo extra ou ids que não são UUID → 422', async () => {
    expect((await tratarDecisaoDoLote(montar(false), { loteId: UUID, corpo: { modo: 'todas' }, credenciais: cred })).status).toBe(401);
    expect((await tratarDecisaoDoLote(montar(), { loteId: 'x', corpo: { modo: 'todas' }, credenciais: cred })).status).toBe(404);
    expect((await tratarDecisaoDoLote(montar(), { loteId: UUID, corpo: { modo: 'todas' }, credenciais: cred })).status).toBe(404);
    for (const corpo of [{ modo: 'apagar' }, { modo: 'todas', extra: 1 }, { modo: 'selecionadas', ids: ['nao-uuid'] }, null]) {
      expect((await tratarDecisaoDoLote(montar(), { loteId: UUID, corpo, credenciais: cred })).status, JSON.stringify(corpo)).toBe(422);
    }
  });
});
