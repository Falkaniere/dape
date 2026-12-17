import { describe, expect, it } from 'vitest';
import { tratarLancamentoManual } from '@/server/casos-de-uso/propostas/portao-lancamento-manual';
import type { DependenciasDoPortaoDePropostas } from '@/server/casos-de-uso/propostas/portao-propostas';
import type { Tx } from '@/server/portas/executor-transacional';

const CHAVE = '01890000-0000-7000-8000-000000000001';
const CONTA = 'c0000000-0000-4000-8000-000000000001';
const bom = { authorization: 'Bearer bom', cookies: {} };
const corpo = (sobre = {}) => ({
  idempotency_key: CHAVE, tipo: 'despesa', valor_texto: '84,90', descricao: 'Mercado', data_texto: null, meio_id: CONTA, destino_id: null,
  parcelas_texto: null, juros_texto: null, categoria: null, estorna_lancamento_id: null, vinculo_id: null, terceiro_apelido: null, ...sobre,
});

function montar() {
  const idem = new Map<string, { status: number; recursoId: string | null }>();
  const eventos: string[] = [];
  let lancamentos = 0;
  let n = 0;
  const guardadas = new Map<string, never>();
  const dep = {
    executor: { comTransacaoDoUsuario: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verificador: { verificar: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' }; } },
    operacao: {
      buscarIdempotencia: async (_t: Tx, k: string) => idem.get(k) ?? null,
      registrarIdempotencia: async (_t: Tx, k: string, _r: string, s: number, id: string | null) => void idem.set(k, { status: s, recursoId: id }),
      registrarEvento: async (_t: Tx, a: string) => void eventos.push(a),
    },
    propostas: {
      inserir: async (_t: Tx, p: { id: string }) => void guardadas.set(p.id, { id: p.id, status: 'pendente', dados: (p as never as { dados: never }).dados, camposFaltantes: (p as never as { camposFaltantes: never }).camposFaltantes, lancamentoId: null } as never),
      bloquear: async (_t: Tx, id: string) => guardadas.get(id) ?? null,
      marcarConfirmada: async () => undefined, irmasAReceber: async () => [],
    },
    lancamentos: { inserir: async () => void lancamentos++, desfazer: async () => 'desfeito', acharOuCriarTerceiro: async () => 't', inserirAReceber: async () => undefined },
    snapshot: { carregar: async () => ({ versaoDados: 1, snapshot: { contas: [{ id: CONTA, nome: 'Itaú', tipo: 'corrente', entraNoCaixa: true, entraNaPosicao: true }], cartoes: [], saldosInformados: [], faturas: [], lancamentos: [], parcelas: [], compromissos: [], rendas: [], aReceber: [], dividas: [] } }) },
    relogio: { hoje: () => '2027-01-05', agora: () => new Date() },
    ids: () => `id-${++n}`,
  } as unknown as DependenciasDoPortaoDePropostas;
  return { dep, eventos, total: () => lancamentos };
}

describe('tratarLancamentoManual', () => {
  it('sem sessão → 401', async () => {
    expect((await tratarLancamentoManual(montar().dep, { corpo: corpo(), credenciais: { authorization: null, cookies: {} }, chaveDoCabecalho: null })).status).toBe(401);
  });
  it('cria com 201, registra evento e idempotência', async () => {
    const m = montar();
    const r = await tratarLancamentoManual(m.dep, { corpo: corpo(), credenciais: bom, chaveDoCabecalho: null });
    expect(r.status).toBe(201);
    expect(r.corpo).toMatchObject({ resumo: 'R$ 84,90 · Mercado · hoje · Itaú' });
    expect(m.eventos).toEqual(['criar']);
  });
  it('clique duplo (mesma chave) cria 1 lançamento', async () => {
    const m = montar();
    const a = await tratarLancamentoManual(m.dep, { corpo: corpo(), credenciais: bom, chaveDoCabecalho: null });
    const b = await tratarLancamentoManual(m.dep, { corpo: corpo(), credenciais: bom, chaveDoCabecalho: null });
    expect(b.status).toBe(200);
    expect((b.corpo as { lancamento_id: string }).lancamento_id).toBe((a.corpo as { lancamento_id: string }).lancamento_id);
    expect(m.total()).toBe(1);
  });
  it('faltando dado → 422 com as perguntas', async () => {
    const r = await tratarLancamentoManual(montar().dep, { corpo: corpo({ valor_texto: 'uns 80' }), credenciais: bom, chaveDoCabecalho: null });
    expect(r.status).toBe(422);
    expect(JSON.stringify(r.corpo)).toContain('valor exato');
  });
  it('corpo com campo de dono é rejeitado', async () => {
    const r = await tratarLancamentoManual(montar().dep, { corpo: corpo({ user_id: CONTA }), credenciais: bom, chaveDoCabecalho: null });
    expect(r).toMatchObject({ status: 422, corpo: { erro: { campo: 'user_id' } } });
  });
  it('sem chave de idempotência → 422', async () => {
    const semChave: Record<string, unknown> = corpo();
    delete semChave['idempotency_key'];
    expect((await tratarLancamentoManual(montar().dep, { corpo: semChave, credenciais: bom, chaveDoCabecalho: null })).status).toBe(422);
  });
});
