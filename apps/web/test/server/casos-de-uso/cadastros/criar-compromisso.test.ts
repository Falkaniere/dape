import { describe, expect, it } from 'vitest';
import { centavos, dataCivil } from '@dape/core';
import { criarCompromisso } from '@/server/casos-de-uso/cadastros/criar-compromisso';
import { TX, depFalsa } from './falsos';

describe('criarCompromisso', () => {
  it('insere o compromisso com valor em centavos', async () => {
    const { dep, linhas } = depFalsa();
    await criarCompromisso(dep, TX, {
      idempotencyKey: 'k', tipo: 'compromissos', descricao: 'IPVA', valor: centavos(60000), recorrencia: 'anual',
      diaVencimento: 20, mesVencimento: 3, inicio: dataCivil('2027-01-05'), fim: null,
    });
    expect(linhas[0]).toMatchObject({ tipo: 'compromissos', valor: 60000, mesVencimento: 3 });
  });
});
