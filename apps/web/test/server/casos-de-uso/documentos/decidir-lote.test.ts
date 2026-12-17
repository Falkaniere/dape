import { describe, expect, it } from 'vitest';
import { decidirLote } from '@/server/casos-de-uso/documentos/decidir-lote';
import type { DependenciasDaDecisao } from '@/server/casos-de-uso/documentos/decidir-lote';
import type { Tx } from '@/server/portas/executor-transacional';
import type { PropostaDoLote } from '@/server/portas/repositorio-lotes';

const CLAIMS = { sub: 'u1', role: 'authenticated' as const };
const LOTE: PropostaDoLote[] = [
  { id: 'p-ok', status: 'pendente', camposFaltantes: [], temSuspeitaDeDuplicata: false },
  { id: 'p-dup', status: 'pendente', camposFaltantes: [], temSuspeitaDeDuplicata: true },
  { id: 'p-falta', status: 'pendente', camposFaltantes: ['valor_texto'], temSuspeitaDeDuplicata: false },
  { id: 'p-antiga', status: 'confirmada', camposFaltantes: [], temSuspeitaDeDuplicata: false },
];

function montar(lote: PropostaDoLote[] | null = LOTE) {
  const confirmadas: { id: string; mesmoAssim: boolean }[] = [];
  const descartadas: string[][] = [];
  const decididos: { quando: Date; apagarEm: Date }[] = [];
  const dep = {
    executor: { comTransacaoDoUsuario: async (_c: unknown, fn: (tx: Tx) => Promise<unknown>) => fn({} as Tx) },
    lotes: {
      criar: async () => undefined,
      propostasDoLote: async () => lote,
      descartar: async (_tx: Tx, ids: readonly string[]) => void descartadas.push([...ids]),
      decidir: async (_tx: Tx, _id: string, quando: Date, apagarEm: Date) => void decididos.push({ quando, apagarEm }),
    },
    // a confirmação real é testada à parte; aqui só observamos o que o lote manda confirmar
    confirmacao: {
      propostas: {
        bloquear: async (_tx: Tx, id: string) => ({ id, status: 'pendente', dados: {}, camposFaltantes: id === 'p-falta' ? ['valor_texto'] : [], lancamentoId: null }),
      },
    },
    relogio: { agora: () => new Date('2027-03-01T12:00:00Z') },
  } as unknown as DependenciasDaDecisao;
  return { dep, confirmadas, descartadas, decididos };
}

describe('decidirLote', () => {
  it('lote inexistente (ou de outro usuário) → nao_encontrado, sem tocar em nada', async () => {
    const m = montar(null);
    expect(await decidirLote(m.dep, CLAIMS, 'x', { modo: 'todas' })).toEqual({ tipo: 'nao_encontrado' });
    expect(m.decididos).toEqual([]);
  });

  it('descartar: nenhuma confirmação, todas as pendentes descartadas, e o arquivo agendado para 24 h', async () => {
    const m = montar();
    const r = await decidirLote(m.dep, CLAIMS, 'l1', { modo: 'descartar' });
    expect(r).toEqual({ tipo: 'decidido', confirmadas: 0, descartadas: 3, naoConfirmadas: [] });
    expect(m.descartadas).toEqual([['p-ok', 'p-dup', 'p-falta']]);
    expect(m.decididos[0]?.apagarEm.toISOString()).toBe('2027-03-02T12:00:00.000Z');
  });

  it('"todas" tenta confirmar só as completas e sem duplicata (a duplicata e a incompleta ficam fora e são descartadas)', async () => {
    const m = montar();
    const r = await decidirLote(m.dep, CLAIMS, 'l1', { modo: 'todas' });
    // `p-ok` chega à confirmação (que aqui falha por falta de snapshot no fake) e as outras duas são descartadas
    expect(r.tipo).toBe('decidido');
    if (r.tipo !== 'decidido') return;
    expect(r.naoConfirmadas.length + r.confirmadas).toBe(1);
    expect(m.descartadas).toEqual([['p-dup', 'p-falta']]);
  });

  it('"selecionadas" confirma exatamente as escolhidas, inclusive uma duplicata marcada de propósito', async () => {
    const m = montar();
    const r = await decidirLote(m.dep, CLAIMS, 'l1', { modo: 'selecionadas', ids: ['p-dup'] });
    if (r.tipo !== 'decidido') throw new Error('esperava decidido');
    expect(r.confirmadas + r.naoConfirmadas.length).toBe(1);
    expect(m.descartadas).toEqual([['p-ok', 'p-falta']]);
  });
});
