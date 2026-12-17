import { describe, expect, it } from 'vitest';
import { criarCartao } from '@/server/casos-de-uso/cadastros/criar-cartao';
import { TX, depFalsa } from './falsos';

describe('criarCartao', () => {
  it('insere o cartão com os dias de fechamento e vencimento', async () => {
    const { dep, linhas } = depFalsa();
    await criarCartao(dep, TX, { idempotencyKey: 'k', tipo: 'cartoes', nome: 'Itaú', diaFechamento: 3, diaVencimento: 10, contaPagamentoId: 'c1' });
    expect(linhas[0]).toMatchObject({ tipo: 'cartoes', diaFechamento: 3, diaVencimento: 10, contaPagamentoId: 'c1' });
  });
});
