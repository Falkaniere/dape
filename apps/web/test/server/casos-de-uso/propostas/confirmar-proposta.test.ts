import { describe, expect, it } from 'vitest';
import { centavos, dataCivil } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { confirmarProposta } from '@/server/casos-de-uso/propostas/confirmar-proposta';
import type { DependenciasDeConfirmacao } from '@/server/casos-de-uso/propostas/confirmar-proposta';
import type { NovaFatura, NovaParcela, NovoLancamento } from '@/server/portas/repositorio-lancamentos';
import type { PropostaBloqueada } from '@/server/portas/repositorio-propostas';
import type { Tx } from '@/server/portas/executor-transacional';

const TX = {} as Tx;
const CONTA = 'c0000000-0000-4000-8000-000000000001';
const CARTAO = 'c0000000-0000-4000-8000-000000000002';

const dadosBase = {
  tipo: 'despesa', valor: 8490, valorTotal: 8490, descricao: 'Mercado', data: '2027-01-05', meioId: CONTA, meioTipo: 'conta', destinoId: null,
  parcelas: 1, jurosPpm: null, categoria: null, estornaId: null, vinculoId: null, vinculoTipo: null, terceiroApelido: null, origem: 'chat',
  kind: 'lancamento', propostaDoLancamentoId: null, parcelaDoDocumento: null,
};

function snapshot(extra: Partial<Snapshot> = {}): Snapshot {
  return {
    contas: [{ id: CONTA, nome: 'Conta Itaú', tipo: 'corrente', entraNoCaixa: true, entraNaPosicao: true }],
    cartoes: [{ id: CARTAO, nome: 'Itaú Visa', diaFechamento: 3, diaVencimento: 10, contaPagamentoId: CONTA }],
    saldosInformados: [], faturas: [], lancamentos: [], parcelas: [], compromissos: [], rendas: [], aReceber: [], dividas: [], ...extra,
  };
}

function montar(propostas: Record<string, Partial<PropostaBloqueada>>, s: Snapshot = snapshot(), irmas: { id: string; dados: unknown }[] = []) {
  const inseridos: { l: NovoLancamento; p: NovaParcela[]; f: NovaFatura[] }[] = [];
  const confirmadas: [string, string][] = [];
  const terceiros: string[] = [];
  const aReceber: unknown[] = [];
  let n = 0;
  const dep: DependenciasDeConfirmacao = {
    propostas: {
      bloquear: async (_t, id) => (propostas[id] ? ({ id, status: 'pendente', dados: dadosBase, camposFaltantes: [], lancamentoId: null, ...propostas[id] } as PropostaBloqueada) : null),
      marcarConfirmada: async (_t, id, l) => void confirmadas.push([id, l]),
      irmasAReceber: async () => irmas,
      inserir: async () => undefined,
    },
    lancamentos: {
      inserir: async (_t, l, p, f) => void inseridos.push({ l, p, f }),
      desfazer: async () => 'desfeito',
      acharOuCriarTerceiro: async (_t, apelido) => (terceiros.push(apelido), 'terceiro-1'),
      inserirAReceber: async (_t, a) => void aReceber.push(a),
    },
    snapshot: { carregar: async () => ({ snapshot: s, versaoDados: 1 }) },
    relogio: { hoje: () => dataCivil('2027-01-05'), agora: () => new Date('2027-01-05T12:00:00Z') },
    ids: () => `id-${++n}`,
  };
  return { dep, inseridos, confirmadas, terceiros, aReceber };
}

describe('confirmarProposta', () => {
  it('proposta inexistente (ou de outro usuário) → nao_encontrada', async () => {
    expect(await confirmarProposta(montar({}).dep, TX, 'x', { confirmarMesmoAssim: false })).toEqual({ tipo: 'nao_encontrada' });
  });

  it('confirma: insere o lançamento e marca a proposta', async () => {
    const m = montar({ p1: {} });
    const r = await confirmarProposta(m.dep, TX, 'p1', { confirmarMesmoAssim: false });
    expect(r).toEqual({ tipo: 'confirmada', lancamentoId: 'id-1' });
    expect(m.inseridos[0]?.l).toMatchObject({ id: 'id-1', tipo: 'despesa', valor: 8490, contaId: CONTA, cartaoId: null, propostaId: 'p1', parcelas: 1 });
    expect(m.inseridos[0]?.p).toEqual([]);
    expect(m.confirmadas).toEqual([['p1', 'id-1']]);
  });

  it('proposta já confirmada devolve o resultado anterior sem inserir de novo', async () => {
    const m = montar({ p1: { status: 'confirmada', lancamentoId: 'L9' } });
    expect(await confirmarProposta(m.dep, TX, 'p1', { confirmarMesmoAssim: false })).toEqual({ tipo: 'ja_confirmada', lancamentoId: 'L9' });
    expect(m.inseridos).toEqual([]);
  });

  it('proposta expirada ou descartada → indisponivel', async () => {
    const m = montar({ p1: { status: 'expirada' } });
    expect(await confirmarProposta(m.dep, TX, 'p1', { confirmarMesmoAssim: false })).toEqual({ tipo: 'indisponivel', status: 'expirada' });
  });

  it('faltando dados → não confirma', async () => {
    const m = montar({ p1: { camposFaltantes: ['valor'], dados: { ...dadosBase, valor: null, valorTotal: null } } });
    expect(await confirmarProposta(m.dep, TX, 'p1', { confirmarMesmoAssim: false })).toEqual({ tipo: 'faltam_dados', campos: ['valor'] });
    expect(m.inseridos).toEqual([]);
  });

  it('duplicata provável → bloqueia; com confirmarMesmoAssim → confirma guardando a referência', async () => {
    const s = snapshot({
      lancamentos: [{
        id: 'antigo', tipo: 'despesa', valor: centavos(8490), valorTotal: centavos(8490), data: dataCivil('2027-01-04'), contaId: CONTA,
        cartaoId: null, contaDestinoId: null, faturaId: null, dividaId: null, compromissoId: null, competencia: null, rendaId: null,
        aReceberId: null, estornaId: null, nParcelas: 1, origem: 'manual', idExterno: null, descricao: 'Mercado',
      }],
    });
    const bloqueada = montar({ p1: {} }, s);
    const r = await confirmarProposta(bloqueada.dep, TX, 'p1', { confirmarMesmoAssim: false });
    expect(r).toEqual({ tipo: 'duplicata', suspeitas: ['"Mercado" de R$ 84,90 em 04/01/2027'] });
    expect(bloqueada.inseridos).toEqual([]);
    const liberada = montar({ p1: {} }, s);
    expect((await confirmarProposta(liberada.dep, TX, 'p1', { confirmarMesmoAssim: true })).tipo).toBe('confirmada');
    expect(liberada.inseridos[0]?.l.duplicataDeId).toBe('antigo');
  });

  it('10x no cartão: 10 parcelas nas faturas certas e faturas novas criadas com as datas padrão', async () => {
    const dados = { ...dadosBase, valor: 180000, valorTotal: 180000, descricao: 'TV', meioId: CARTAO, meioTipo: 'cartao', parcelas: 10 };
    const m = montar({ p1: { dados } });
    await confirmarProposta(m.dep, TX, 'p1', { confirmarMesmoAssim: false });
    const { l, p, f } = m.inseridos[0]!;
    expect(l).toMatchObject({ cartaoId: CARTAO, contaId: null, parcelas: 10, valorTotal: 180000 });
    expect(p).toHaveLength(10);
    expect(p.every((x) => x.valor === 18000)).toBe(true);
    expect(p.map((x) => x.competencia)[0]).toBe('2027-02');
    expect(p.map((x) => x.competencia)[9]).toBe('2027-11');
    expect(f).toHaveLength(10);
    expect(f[0]).toMatchObject({ cartaoId: CARTAO, competencia: '2027-02', fechaEm: '2027-02-03', venceEm: '2027-02-10' });
    expect(p[0]?.faturaId).toBe(f[0]?.id);
  });

  it('usa a fatura já conhecida em vez de criar outra', async () => {
    const s = snapshot({ faturas: [{ id: 'f-fev', cartaoId: CARTAO, competencia: '2027-02' as never, fechaEm: dataCivil('2027-02-05'), venceEm: dataCivil('2027-02-12'), totalInformado: null }] });
    const dados = { ...dadosBase, valor: 5000, valorTotal: 5000, meioId: CARTAO, meioTipo: 'cartao' };
    const m = montar({ p1: { dados } }, s);
    await confirmarProposta(m.dep, TX, 'p1', { confirmarMesmoAssim: false });
    expect(m.inseridos[0]?.f).toEqual([]);
    expect(m.inseridos[0]?.p[0]?.faturaId).toBe('f-fev');
  });

  it('parcelado em conta: vencimentos no mesmo dia dos meses seguintes', async () => {
    const dados = { ...dadosBase, valor: 30000, valorTotal: 30000, parcelas: 3, data: '2027-01-31' };
    const m = montar({ p1: { dados } });
    await confirmarProposta(m.dep, TX, 'p1', { confirmarMesmoAssim: false });
    expect(m.inseridos[0]?.p.map((x) => x.venceEm)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it('terceiro: confirma também a proposta a_receber irmã, criando o terceiro', async () => {
    const dados = { ...dadosBase, terceiroApelido: 'Maria', valor: 20000, valorTotal: 20000 };
    const irma = { id: 'p2', dados: { ...dados, kind: 'a_receber', propostaDoLancamentoId: 'p1' } };
    const m = montar({ p1: { dados } }, snapshot(), [irma]);
    await confirmarProposta(m.dep, TX, 'p1', { confirmarMesmoAssim: false });
    expect(m.terceiros).toEqual(['Maria']);
    expect(m.aReceber).toEqual([{ id: expect.any(String), terceiroId: 'terceiro-1', lancamentoId: 'id-1', valor: 20000 }]);
    expect(m.confirmadas.map((c) => c[0])).toEqual(['p1', 'p2']);
  });

  it('proposta a_receber não é confirmada sozinha', async () => {
    const m = montar({ p2: { dados: { ...dadosBase, kind: 'a_receber', propostaDoLancamentoId: 'p1' } } });
    expect((await confirmarProposta(m.dep, TX, 'p2', { confirmarMesmoAssim: false })).tipo).toBe('indisponivel');
  });

  it('pagamento de compromisso vincula a ocorrência pela competência da data', async () => {
    const dados = { ...dadosBase, tipo: 'despesa', vinculoTipo: 'compromisso', vinculoId: 'comp-1', data: '2027-02-05' };
    const m = montar({ p1: { dados } });
    await confirmarProposta(m.dep, TX, 'p1', { confirmarMesmoAssim: false });
    expect(m.inseridos[0]?.l).toMatchObject({ compromissoId: 'comp-1', competencia: '2027-02' });
  });
});
