import { describe, expect, it } from 'vitest';
import { centavos, dataCivil } from '@dape/core';
import { criarRenda } from '@/server/casos-de-uso/cadastros/criar-renda';
import { TX, depFalsa } from './falsos';

describe('criarRenda', () => {
  it('insere a renda fixa', async () => {
    const { dep, linhas } = depFalsa();
    await criarRenda(dep, TX, {
      idempotencyKey: 'k', tipo: 'rendas', renda: 'fixa', descricao: 'Salário', valor: centavos(520000), piso: null, dia: 5,
      competencia: null, inicio: dataCivil('2027-01-05'), fim: null, contaId: 'c1',
    });
    expect(linhas[0]).toMatchObject({ tipo: 'rendas', renda: 'fixa', valor: 520000, dia: 5, contaId: 'c1' });
  });
});
