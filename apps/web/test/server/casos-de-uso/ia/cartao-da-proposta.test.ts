import { describe, expect, it } from 'vitest';
import { cartaoDaProposta } from '@/server/casos-de-uso/ia/cartao-da-proposta';
import type { PropostaDaConversa } from '@/server/portas/repositorio-conversas';

const dados = (sobre: Record<string, unknown> = {}) => ({
  tipo: 'despesa', valor: 8490, valorTotal: 8490, descricao: 'Mercado', data: '2027-01-05', meioId: 'cc', meioTipo: 'conta', destinoId: null,
  parcelas: 1, jurosPpm: null, categoria: null, estornaId: null, vinculoId: null, vinculoTipo: null, terceiroApelido: null, origem: 'chat',
  kind: 'lancamento', propostaDoLancamentoId: null, parcelaDoDocumento: null, ...sobre,
});
const proposta = (d: unknown, sobre: Partial<PropostaDaConversa> = {}): PropostaDaConversa => ({ id: 'p1', mensagemId: 'm1', status: 'pendente', dados: d, lancamentoId: null, ...sobre });
const meios = new Map([['cc', 'Conta Itaú']]);

describe('cartaoDaProposta', () => {
  it('desenha valor, data e meio a partir dos dados gravados', () => {
    expect(cartaoDaProposta(proposta(dados()), meios)).toMatchObject({ descricao: 'Mercado', valor: 'R$ 84,90', data: '05/01/2027', meio: 'Conta Itaú', parcelas: 1, status: 'pendente' });
  });

  it('parcelado mostra o total e as parcelas', () => {
    const c = cartaoDaProposta(proposta(dados({ valor: 18000, valorTotal: 180000, parcelas: 10 })), meios);
    expect(c).toMatchObject({ valor: 'R$ 1.800,00', parcelas: 10 });
  });

  it('sem valor, o cartão vem sem valor (a IA não preenche)', () => {
    expect(cartaoDaProposta(proposta(dados({ valor: null, valorTotal: null })), meios)?.valor).toBeNull();
  });

  it('dados ilegíveis ou a_receber não viram cartão', () => {
    expect(cartaoDaProposta(proposta({ lixo: true }), meios)).toBeNull();
    expect(cartaoDaProposta(proposta(dados({ kind: 'a_receber' })), meios)).toBeNull();
  });

  it('meio desconhecido vira null', () => {
    expect(cartaoDaProposta(proposta(dados({ meioId: 'outro' })), meios)?.meio).toBeNull();
  });
});
