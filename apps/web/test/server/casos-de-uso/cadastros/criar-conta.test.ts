import { describe, expect, it } from 'vitest';
import { criarConta } from '@/server/casos-de-uso/cadastros/criar-conta';
import { TX, depFalsa } from './falsos';

describe('criarConta', () => {
  it('insere a conta com o id gerado no servidor e devolve o id', async () => {
    const { dep, linhas } = depFalsa();
    const id = await criarConta(dep, TX, { idempotencyKey: 'k', tipo: 'contas', nome: 'Itaú', conta: 'corrente', entraNoCaixa: true, entraNaPosicao: true });
    expect(id).toBe('id-1');
    expect(linhas).toEqual([{ tipo: 'contas', id: 'id-1', nome: 'Itaú', conta: 'corrente', entraNoCaixa: true, entraNaPosicao: true }]);
  });
});
