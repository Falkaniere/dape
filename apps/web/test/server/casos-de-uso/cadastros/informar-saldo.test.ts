import { describe, expect, it } from 'vitest';
import { centavos } from '@dape/core';
import { informarSaldo } from '@/server/casos-de-uso/cadastros/informar-saldo';
import { TX, depFalsa } from './falsos';

describe('informarSaldo', () => {
  it('grava uma nova âncora na data de hoje', async () => {
    const { dep, linhas } = depFalsa();
    await informarSaldo(dep, TX, { idempotencyKey: 'k', tipo: 'saldos', contaId: 'c1', dividaId: null, valor: centavos(-15000) });
    expect(linhas[0]).toMatchObject({ tipo: 'saldos', contaId: 'c1', data: '2027-01-05', valor: -15000 });
  });
});
