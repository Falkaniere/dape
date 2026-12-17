import { describe, expect, it } from 'vitest';
import { dataCivil } from '@dape/core';
import { registrarLancamentoManual } from '@/server/casos-de-uso/propostas/registrar-lancamento-manual';
import type { DependenciasDeConfirmacao } from '@/server/casos-de-uso/propostas/confirmar-proposta';
import type { Tx } from '@/server/portas/executor-transacional';
import type { PropostaBloqueada } from '@/server/portas/repositorio-propostas';

const CONTA = 'c0000000-0000-4000-8000-000000000001';
const entrada = (sobre = {}) => ({
  tipo: 'despesa' as const, valor_texto: '84,90', descricao: 'Mercado', data_texto: null, meio_id: CONTA, destino_id: null, parcelas_texto: null,
  juros_texto: null, categoria: null, estorna_lancamento_id: null, vinculo_id: null, terceiro_apelido: null, ...sobre,
});

function montar() {
  const guardadas = new Map<string, PropostaBloqueada>();
  const inseridos: string[] = [];
  let n = 0;
  const dep = {
    propostas: {
      inserir: async (_t: Tx, p: { id: string; dados: unknown; camposFaltantes: string[] }) => void guardadas.set(p.id, { id: p.id, status: 'pendente', dados: p.dados, camposFaltantes: p.camposFaltantes, lancamentoId: null }),
      bloquear: async (_t: Tx, id: string) => guardadas.get(id) ?? null,
      marcarConfirmada: async (_t: Tx, id: string, l: string) => void guardadas.set(id, { ...(guardadas.get(id) as PropostaBloqueada), status: 'confirmada', lancamentoId: l }),
      irmasAReceber: async () => [],
    },
    lancamentos: { inserir: async (_t: Tx, l: { id: string }) => void inseridos.push(l.id), desfazer: async () => 'desfeito', acharOuCriarTerceiro: async () => 't', inserirAReceber: async () => undefined },
    snapshot: { carregar: async () => ({ versaoDados: 1, snapshot: { contas: [{ id: CONTA, nome: 'Itaú', tipo: 'corrente', entraNoCaixa: true, entraNaPosicao: true }], cartoes: [], saldosInformados: [], faturas: [], lancamentos: [], parcelas: [], compromissos: [], rendas: [], aReceber: [], dividas: [] } }) },
    relogio: { hoje: () => dataCivil('2027-01-05'), agora: () => new Date() },
    ids: () => `id-${++n}`,
  } as unknown as DependenciasDeConfirmacao;
  return { dep, inseridos };
}

describe('registrarLancamentoManual', () => {
  it('cria a proposta e confirma em seguida', async () => {
    const m = montar();
    const r = await registrarLancamentoManual(m.dep, {} as Tx, entrada(), { confirmarMesmoAssim: false });
    expect(r).toMatchObject({ tipo: 'criado', resumo: 'R$ 84,90 · Mercado · hoje · Itaú' });
    expect(m.inseridos).toHaveLength(1);
  });
  it('faltando dado → devolve as perguntas e não cria lançamento', async () => {
    const m = montar();
    const r = await registrarLancamentoManual(m.dep, {} as Tx, entrada({ valor_texto: 'uns 80' }), { confirmarMesmoAssim: false });
    expect(r).toMatchObject({ tipo: 'faltando', faltando: [{ campo: 'valor' }] });
    expect(m.inseridos).toEqual([]);
  });
});
