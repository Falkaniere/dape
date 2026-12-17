import { describe, expect, it } from 'vitest';
import { obterConversa } from '@/server/casos-de-uso/ia/obter-conversa';
import type { Tx } from '@/server/portas/executor-transacional';
import { golden02 } from '../../ia/tools/apoio';

const dados = {
  tipo: 'despesa', valor: 8490, valorTotal: 8490, descricao: 'Mercado', data: '2027-03-01', meioId: 'cc', meioTipo: 'conta', destinoId: null,
  parcelas: 1, jurosPpm: null, categoria: null, estornaId: null, vinculoId: null, vinculoTipo: null, terceiroApelido: null, origem: 'chat',
  kind: 'lancamento', propostaDoLancamentoId: null, parcelaDoDocumento: null,
};

describe('obterConversa', () => {
  it('liga cada cartão à mensagem que o originou e lista os meios', async () => {
    const r = await obterConversa(
      {
        snapshot: { carregar: async () => ({ snapshot: golden02.snapshot, versaoDados: 1 }) },
        conversas: {
          conversaAtual: async () => 'c1',
          adicionar: async () => undefined,
          ultimas: async () => [{ id: 'm1', papel: 'usuario', texto: 'mercado 84,90' }, { id: 'm2', papel: 'assistente', texto: 'Anotei.' }],
          propostasDasMensagens: async () => [{ id: 'p1', mensagemId: 'm1', status: 'pendente', dados, lancamentoId: null }],
        },
      },
      {} as Tx,
      'novo',
    );
    expect(r.mensagens[0]?.cartoes).toHaveLength(1);
    expect(r.mensagens[0]?.cartoes[0]).toMatchObject({ valor: 'R$ 84,90', meio: 'Conta Itaú' });
    expect(r.mensagens[1]?.cartoes).toEqual([]);
    expect(r.meios.map((m) => m.id)).toEqual(['cc', 'cart']);
  });
});
