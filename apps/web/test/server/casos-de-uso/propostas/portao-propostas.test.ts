import { describe, expect, it } from 'vitest';
import { dataCivil } from '@dape/core';
import { tratarConfirmacao, tratarDesfazer } from '@/server/casos-de-uso/propostas/portao-propostas';
import type { DependenciasDoPortaoDePropostas } from '@/server/casos-de-uso/propostas/portao-propostas';
import type { Tx } from '@/server/portas/executor-transacional';

const ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USUARIO = '11111111-1111-4111-8111-111111111111';
const bom = { authorization: 'Bearer bom', cookies: {} };

function montar(sobre: { confirmar?: unknown; desfazer?: string } = {}) {
  const eventos: string[] = [];
  const idem = new Map<string, { status: number; recursoId: string | null }>();
  const escritas: (boolean | undefined)[] = [];
  const dep = {
    executor: { comTransacaoDoUsuario: async (_c: unknown, fn: (t: Tx) => Promise<unknown>, o?: { escrita?: boolean }) => (escritas.push(o?.escrita), fn({} as Tx)) },
    verificador: { verificar: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: USUARIO, role: 'authenticated' as const }; } },
    operacao: {
      buscarIdempotencia: async (_t: Tx, k: string) => idem.get(k) ?? null,
      registrarIdempotencia: async (_t: Tx, k: string, _r: string, s: number, id: string | null) => void idem.set(k, { status: s, recursoId: id }),
      registrarEvento: async (_t: Tx, a: string) => void eventos.push(a),
    },
    propostas: {
      bloquear: async () => (sobre.confirmar === undefined ? null : sobre.confirmar),
      marcarConfirmada: async () => undefined, irmasAReceber: async () => [], inserir: async () => undefined,
    },
    lancamentos: { inserir: async () => undefined, desfazer: async () => sobre.desfazer ?? 'desfeito', acharOuCriarTerceiro: async () => 't', inserirAReceber: async () => undefined },
    snapshot: { carregar: async () => ({ snapshot: { contas: [], cartoes: [], saldosInformados: [], faturas: [], lancamentos: [], parcelas: [], compromissos: [], rendas: [], aReceber: [], dividas: [] }, versaoDados: 1 }) },
    relogio: { hoje: () => dataCivil('2027-01-05'), agora: () => new Date() },
    ids: (() => { let n = 0; return () => `id-${++n}`; })(),
  } as unknown as DependenciasDoPortaoDePropostas;
  return { dep, eventos, idem, escritas };
}

describe('tratarConfirmacao', () => {
  it('sem sessão → 401', async () => {
    expect((await tratarConfirmacao(montar().dep, { propostaId: ID, corpo: null, credenciais: { authorization: null, cookies: {} } })).status).toBe(401);
  });
  it('id que não é UUID → 404 (sem tocar no banco)', async () => {
    const m = montar();
    expect((await tratarConfirmacao(m.dep, { propostaId: 'abc', corpo: null, credenciais: bom })).status).toBe(404);
    expect(m.escritas).toEqual([]);
  });
  it('proposta inexistente (ou de outro usuário) → 404', async () => {
    expect((await tratarConfirmacao(montar().dep, { propostaId: ID, corpo: null, credenciais: bom })).status).toBe(404);
  });
  it('já confirmada → 200 repetido, sem novo evento', async () => {
    const m = montar({ confirmar: { id: ID, status: 'confirmada', dados: {}, camposFaltantes: [], lancamentoId: 'L1' } });
    const r = await tratarConfirmacao(m.dep, { propostaId: ID, corpo: null, credenciais: bom });
    expect(r).toEqual({ status: 200, corpo: { lancamento_id: 'L1', repetido: true } });
    expect(m.eventos).toEqual([]);
    expect(m.escritas).toEqual([true]);
  });
  it('chave de idempotência inválida → 422', async () => {
    expect((await tratarConfirmacao(montar().dep, { propostaId: ID, corpo: { idempotency_key: 'x' }, credenciais: bom })).status).toBe(422);
  });
  it('proposta expirada → 409', async () => {
    const m = montar({ confirmar: { id: ID, status: 'expirada', dados: {}, camposFaltantes: [], lancamentoId: null } });
    expect((await tratarConfirmacao(m.dep, { propostaId: ID, corpo: null, credenciais: bom })).status).toBe(409);
  });
});

describe('tratarDesfazer', () => {
  it('desfaz com 200 e registra o evento uma vez', async () => {
    const m = montar();
    expect((await tratarDesfazer(m.dep, { lancamentoId: ID, credenciais: bom })).status).toBe(200);
    expect(m.eventos).toEqual(['desfazer']);
  });
  it('desfazer de novo → 200 sem novo evento', async () => {
    const m = montar({ desfazer: 'ja_desfeito' });
    expect((await tratarDesfazer(m.dep, { lancamentoId: ID, credenciais: bom })).status).toBe(200);
    expect(m.eventos).toEqual([]);
  });
  it('inexistente ou de outro usuário → 404', async () => {
    expect((await tratarDesfazer(montar({ desfazer: 'nao_encontrado' }).dep, { lancamentoId: ID, credenciais: bom })).status).toBe(404);
  });
  it('sem sessão → 401', async () => {
    expect((await tratarDesfazer(montar().dep, { lancamentoId: ID, credenciais: { authorization: null, cookies: {} } })).status).toBe(401);
  });
});
