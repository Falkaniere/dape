import { describe, expect, it } from 'vitest';
import { centavos, dataCivil } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { criarProposta } from '@/server/casos-de-uso/propostas/criar-proposta';
import type { EntradaLancamento } from '@/server/validacao/entrada-lancamento';
import type { NovaProposta } from '@/server/portas/repositorio-propostas';
import type { Tx } from '@/server/portas/executor-transacional';

const TX = {} as Tx;
const CONTA = 'c0000000-0000-4000-8000-000000000001';
const CARTAO = 'c0000000-0000-4000-8000-000000000002';
const OUTRO_USUARIO = 'f0000000-0000-4000-8000-0000000000ff';

function snapshot(): Snapshot {
  return {
    contas: [{ id: CONTA, nome: 'Conta Itaú', tipo: 'corrente', entraNoCaixa: true, entraNaPosicao: true }],
    saldosInformados: [], faturas: [], parcelas: [], compromissos: [], rendas: [], aReceber: [], dividas: [],
    cartoes: [{ id: CARTAO, nome: 'Itaú Visa', diaFechamento: 3, diaVencimento: 10, contaPagamentoId: CONTA }],
    lancamentos: [],
  };
}

function montar(s: Snapshot = snapshot()) {
  const gravadas: NovaProposta[] = [];
  let n = 0;
  const dep = {
    repo: { inserir: async (_tx: Tx, p: NovaProposta) => void gravadas.push(p) },
    snapshot: { carregar: async () => ({ snapshot: s, versaoDados: 1 }) },
    relogio: { hoje: () => dataCivil('2027-01-05'), agora: () => new Date('2027-01-05T12:00:00Z') },
    ids: () => `prop-${++n}`,
  };
  return { dep, gravadas };
}

const entrada = (sobre: Partial<EntradaLancamento> = {}): EntradaLancamento => ({
  tipo: 'despesa', valor_texto: '84,90', descricao: 'Mercado', data_texto: null, meio_id: CONTA, destino_id: null,
  parcelas_texto: null, juros_texto: null, categoria: null, estorna_lancamento_id: null, vinculo_id: null, terceiro_apelido: null, ...sobre,
});

describe('criarProposta', () => {
  it('"84,90" com meio definido → pendente, com o resumo formatado pelo core', async () => {
    const { dep, gravadas } = montar();
    const r = await criarProposta(dep, TX, entrada(), 'chat');
    expect(r).toMatchObject({ proposta_id: 'prop-1', status: 'pendente', faltando: [], resumo: 'R$ 84,90 · Mercado · hoje · Conta Itaú' });
    expect(gravadas).toHaveLength(1);
    expect(gravadas[0]?.camposFaltantes).toEqual([]);
    expect(gravadas[0]?.dados).toMatchObject({ valor: 8490, valorTotal: 8490, data: '2027-01-05', meioId: CONTA, meioTipo: 'conta', origem: 'chat' });
  });

  it('"uns 80" → precisa_de_dados, perguntando o valor exato (e não grava palpite)', async () => {
    const { dep, gravadas } = montar();
    const r = await criarProposta(dep, TX, entrada({ valor_texto: 'uns 80' }), 'chat');
    expect(r.status).toBe('precisa_de_dados');
    expect(r.faltando).toEqual([{ campo: 'valor', pergunta: 'Preciso do valor exato. Qual é, certinho?' }]);
    expect(gravadas[0]?.camposFaltantes).toEqual(['valor']);
    expect((gravadas[0]?.dados as { valor: number | null }).valor).toBeNull();
  });

  it('"84.90" é ambíguo → pergunta com exemplo', async () => {
    const r = await criarProposta(montar().dep, TX, entrada({ valor_texto: '84.90' }), 'chat');
    expect(r.faltando[0]?.campo).toBe('valor');
    expect(r.faltando[0]?.pergunta).toContain('84,90');
  });

  it('meio_id de outro usuário e meio_id inexistente dão EXATAMENTE a mesma resposta', async () => {
    const a = await criarProposta(montar().dep, TX, entrada({ meio_id: OUTRO_USUARIO }), 'chat');
    const b = await criarProposta(montar().dep, TX, entrada({ meio_id: 'a0000000-0000-4000-8000-000000000000' }), 'chat');
    expect(a.status).toBe('precisa_de_dados');
    expect(a.faltando).toEqual([{ campo: 'meio', pergunta: 'Foi em qual conta ou cartão?' }]);
    expect({ ...a, proposta_id: '' }).toEqual({ ...b, proposta_id: '' });
  });

  it('sem meio → pergunta o meio', async () => {
    const r = await criarProposta(montar().dep, TX, entrada({ meio_id: null }), 'chat');
    expect(r.faltando).toEqual([{ campo: 'meio', pergunta: 'Foi em qual conta ou cartão?' }]);
  });

  it('10x no cartão: os efeitos citam a fatura e o vencimento corretos e as parcelas', async () => {
    const { dep, gravadas } = montar();
    const r = await criarProposta(dep, TX, entrada({ valor_texto: '1.800', descricao: 'TV', meio_id: CARTAO, parcelas_texto: '10x' }), 'chat');
    expect(r.status).toBe('pendente');
    expect(r.resumo).toBe('R$ 1.800,00 em 10x · TV · hoje · Itaú Visa');
    expect(r.efeitos).toEqual([
      'Entra na fatura de fevereiro de 2027, que vence em 10/02/2027.',
      '10 parcelas de R$ 180,00, de fevereiro de 2027 a novembro de 2027, sem juros.',
      'Não sai dinheiro da conta agora: o cartão só debita no vencimento da fatura.',
    ]);
    expect(gravadas[0]?.dados).toMatchObject({ valor: 180000, valorTotal: 180000, parcelas: 10, meioTipo: 'cartao' });
  });

  it('com juros: o total sai da tabela Price do core', async () => {
    const r = await criarProposta(montar().dep, TX, entrada({ valor_texto: '1.800', meio_id: CARTAO, parcelas_texto: '10x', juros_texto: '1,99% ao mês' }), 'chat');
    expect(r.efeitos[1]).toBe('10 parcelas de R$ 200,28, de fevereiro de 2027 a novembro de 2027, com juros de 1,99% ao mês (total R$ 2.002,80).');
  });

  it('despesa parcelada em conta lista as saídas mensais', async () => {
    const r = await criarProposta(montar().dep, TX, entrada({ valor_texto: '300', meio_id: CONTA, parcelas_texto: '3x', data_texto: '05/01' }), 'chat');
    expect(r.efeitos[0]).toBe('Sai da conta Conta Itaú em 3 parcelas de R$ 100,00, a primeira em 05/01/2027.');
  });

  it('parcelas inválidas → pergunta', async () => {
    const r = await criarProposta(montar().dep, TX, entrada({ parcelas_texto: '0x' }), 'chat');
    expect(r.faltando[0]?.campo).toBe('parcelas');
  });

  it('data que não entendo → pergunta; "ontem" vira a data certa', async () => {
    const ruim = await criarProposta(montar().dep, TX, entrada({ data_texto: 'semana passada' }), 'chat');
    expect(ruim.faltando[0]).toEqual({ campo: 'data', pergunta: 'Em que dia foi?' });
    const { dep, gravadas } = montar();
    const ok = await criarProposta(dep, TX, entrada({ data_texto: 'ontem' }), 'chat');
    expect(ok.resumo).toContain('ontem');
    expect((gravadas[0]?.dados as { data: string }).data).toBe('2027-01-04');
  });

  it('terceiro_apelido cria também uma proposta de a_receber sem data', async () => {
    const { dep, gravadas } = montar();
    const r = await criarProposta(dep, TX, entrada({ valor_texto: '200', descricao: 'Presente', meio_id: CARTAO, terceiro_apelido: 'Maria' }), 'chat');
    expect(gravadas).toHaveLength(2);
    expect(gravadas[1]?.dados).toMatchObject({ kind: 'a_receber', terceiroApelido: 'Maria', valor: 20000, propostaDoLancamentoId: 'prop-1' });
    expect(r.efeitos.join(' ')).toContain('Maria');
    expect(r.efeitos.join(' ')).toContain('sem data combinada');
    expect(r.proposta_id).toBe('prop-1');
  });

  it('duplicata provável é sinalizada e a proposta aponta o lançamento suspeito', async () => {
    const s = snapshot();
    s.lancamentos.push({
      id: 'l-antigo', tipo: 'despesa', valor: centavos(8490), valorTotal: centavos(8490), data: dataCivil('2027-01-04'), contaId: CONTA,
      cartaoId: null, contaDestinoId: null, faturaId: null, dividaId: null, compromissoId: null, competencia: null, rendaId: null,
      aReceberId: null, estornaId: null, nParcelas: 1, origem: 'manual', idExterno: null, descricao: 'Mercado',
    });
    const { dep, gravadas } = montar(s);
    const r = await criarProposta(dep, TX, entrada(), 'pdf');
    expect(r.suspeitas_duplicata).toEqual(['Parece com "Mercado" de R$ 84,90 em 04/01/2027.']);
    expect(gravadas[0]?.suspeitaDuplicataDe).toBe('l-antigo');
  });

  it('estorno exige o lançamento original (e resolve só entre os do próprio usuário)', async () => {
    const r = await criarProposta(montar().dep, TX, entrada({ tipo: 'estorno', estorna_lancamento_id: OUTRO_USUARIO }), 'chat');
    expect(r.faltando).toEqual([{ campo: 'estorna_lancamento', pergunta: 'Qual compra você quer estornar?' }]);
  });

  it('pagamento de fatura exige o vínculo com a fatura', async () => {
    const r = await criarProposta(montar().dep, TX, entrada({ tipo: 'pagamento_fatura', vinculo_id: null }), 'chat');
    expect(r.faltando.map((f) => f.campo)).toContain('vinculo');
  });

  it('transferência exige conta de destino', async () => {
    const r = await criarProposta(montar().dep, TX, entrada({ tipo: 'transferencia', destino_id: null }), 'chat');
    expect(r.faltando.map((f) => f.campo)).toContain('destino');
  });

  it('receita só em conta (cartão não recebe)', async () => {
    const r = await criarProposta(montar().dep, TX, entrada({ tipo: 'receita', meio_id: CARTAO }), 'chat');
    expect(r.faltando.map((f) => f.campo)).toContain('meio');
  });
});
