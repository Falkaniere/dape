import { describe, expect, it } from 'vitest';
import { tratarConsentimento } from '@/server/casos-de-uso/ia/tratar-consentimento';
import type { DependenciasDoConsentimento } from '@/server/casos-de-uso/ia/tratar-consentimento';
import type { Tx } from '@/server/portas/executor-transacional';

const bom = { authorization: 'Bearer bom', cookies: {} };
function montar(vigente = false) {
  const eventos: string[] = [];
  const registros: string[] = [];
  const dep: DependenciasDoConsentimento = {
    executor: { comTransacaoDoUsuario: async (_c, fn) => fn({} as Tx) },
    verificador: { verificar: async (t) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    uso: {
      consentimentoVigente: async () => vigente, aceitarConsentimento: async (_t, v) => void registros.push(`aceitar ${v}`),
      revogarConsentimento: async () => void registros.push('revogar'), reservar: async () => true, acertar: async () => undefined,
    },
    operacao: { buscarIdempotencia: async () => null, registrarIdempotencia: async () => undefined, registrarEvento: async (_t, a) => void eventos.push(a) },
  };
  return { dep, eventos, registros };
}

describe('tratarConsentimento', () => {
  it('sem sessão → 401', async () => {
    expect((await tratarConsentimento(montar().dep, { metodo: 'POST', corpo: { versao: 'v1' }, credenciais: { authorization: null, cookies: {} } })).status).toBe(401);
  });
  it('aceita a versão vigente do termo e registra o evento', async () => {
    const m = montar();
    expect((await tratarConsentimento(m.dep, { metodo: 'POST', corpo: { versao: 'v1' }, credenciais: bom })).status).toBe(200);
    expect(m.registros).toEqual(['aceitar v1']);
    expect(m.eventos).toEqual(['aceitar']);
  });
  it('já aceito: não duplica', async () => {
    const m = montar(true);
    await tratarConsentimento(m.dep, { metodo: 'POST', corpo: { versao: 'v1' }, credenciais: bom });
    expect(m.registros).toEqual([]);
  });
  it('versão antiga ou corpo estranho → 422', async () => {
    expect((await tratarConsentimento(montar().dep, { metodo: 'POST', corpo: { versao: 'v0' }, credenciais: bom })).status).toBe(422);
    expect((await tratarConsentimento(montar().dep, { metodo: 'POST', corpo: { versao: 'v1', user_id: 'x' }, credenciais: bom })).status).toBe(422);
  });
  it('DELETE retira o aceite', async () => {
    const m = montar(true);
    expect((await tratarConsentimento(m.dep, { metodo: 'DELETE', corpo: null, credenciais: bom })).status).toBe(200);
    expect(m.registros).toEqual(['revogar']);
    expect(m.eventos).toEqual(['revogar']);
  });
});
