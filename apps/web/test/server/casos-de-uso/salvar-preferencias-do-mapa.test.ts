import { describe, expect, it } from 'vitest';
import { salvarPreferenciasDoMapa } from '@/server/casos-de-uso/salvar-preferencias-do-mapa';
import type { DependenciasDasPreferencias } from '@/server/casos-de-uso/salvar-preferencias-do-mapa';
import type { Preferencias } from '@/server/portas/repositorio-preferencias';
import type { Tx } from '@/server/portas/executor-transacional';

const CHAVE = '01890000-0000-7000-8000-000000000001';
const bom = { authorization: 'Bearer bom', cookies: {} };

function montar() {
  const salvos: Partial<Preferencias>[] = [];
  const idem = new Set<string>();
  const dep: DependenciasDasPreferencias = {
    executor: { comTransacaoDoUsuario: async (_c, fn) => fn({} as Tx) },
    verificador: { verificar: async (t) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    preferencias: { carregar: async () => { throw new Error('não usado'); }, salvar: async (_t, a) => void salvos.push(a) },
    operacao: {
      buscarIdempotencia: async (_t, k) => (idem.has(k) ? { status: 200, recursoId: null } : null),
      registrarIdempotencia: async (_t, k) => void idem.add(k), registrarEvento: async () => undefined,
    },
  };
  return { dep, salvos };
}

describe('salvarPreferenciasDoMapa', () => {
  it('sem sessão → 401', async () => {
    expect((await salvarPreferenciasDoMapa(montar().dep, { corpo: {}, credenciais: { authorization: null, cookies: {} } })).status).toBe(401);
  });
  it('lê o gasto diário em centavos pelo core e salva só o que veio', async () => {
    const m = montar();
    const r = await salvarPreferenciasDoMapa(m.dep, { corpo: { idempotency_key: CHAVE, gasto_diario_texto: '50', estrategia_sobra: 'ordem_manual' }, credenciais: bom });
    expect(r.status).toBe(200);
    expect(m.salvos).toEqual([{ gastoDiario: 5000, estrategiaSobra: 'ordem_manual' }]);
  });
  it('gasto zero e data alvo (ou nula)', async () => {
    const m = montar();
    await salvarPreferenciasDoMapa(m.dep, { corpo: { idempotency_key: CHAVE, gasto_diario_texto: '0', data_alvo: '2027-05-01' }, credenciais: bom });
    expect(m.salvos[0]).toEqual({ gastoDiario: 0, dataAlvo: '2027-05-01' });
  });
  it('valor impreciso → 422; data inexistente → 422; user_id → 422', async () => {
    const m = montar();
    expect((await salvarPreferenciasDoMapa(m.dep, { corpo: { idempotency_key: CHAVE, gasto_diario_texto: 'uns 50' }, credenciais: bom })).status).toBe(422);
    expect((await salvarPreferenciasDoMapa(m.dep, { corpo: { idempotency_key: CHAVE, data_alvo: '2027-02-30' }, credenciais: bom })).status).toBe(422);
    expect((await salvarPreferenciasDoMapa(m.dep, { corpo: { idempotency_key: CHAVE, user_id: 'x' }, credenciais: bom })).status).toBe(422);
    expect(m.salvos).toEqual([]);
  });
  it('mesma chave duas vezes grava uma vez', async () => {
    const m = montar();
    const corpo = { idempotency_key: CHAVE, gasto_diario_texto: '50' };
    await salvarPreferenciasDoMapa(m.dep, { corpo, credenciais: bom });
    expect((await salvarPreferenciasDoMapa(m.dep, { corpo, credenciais: bom })).corpo).toEqual({ repetido: true });
    expect(m.salvos).toHaveLength(1);
  });
});
