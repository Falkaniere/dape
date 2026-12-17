import { describe, expect, it } from 'vitest';
import { centavos, ppm } from '@dape/core';
import { criarDivida } from '@/server/casos-de-uso/cadastros/criar-divida';
import { TX, depFalsa } from './falsos';

const base = { idempotencyKey: 'k', tipo: 'dividas' as const, divida: 'rotativo' as const, credor: 'Itaú', taxa: ppm(145000), pagamentoPlanejado: centavos(30000), diaVencimento: 15, prioridade: 1 };

describe('criarDivida', () => {
  it('com saldo informado cria a dívida e a âncora de saldo de hoje', async () => {
    const { dep, linhas } = depFalsa();
    const id = await criarDivida(dep, TX, { ...base, saldo: centavos(300000) });
    expect(id).toBe('id-1');
    expect(linhas).toHaveLength(2);
    expect(linhas[1]).toMatchObject({ tipo: 'saldos', dividaId: 'id-1', contaId: null, data: '2027-01-05', valor: 300000 });
  });
  it('sem saldo cria só a dívida (fica pendente na projeção)', async () => {
    const { dep, linhas } = depFalsa();
    await criarDivida(dep, TX, { ...base, saldo: null });
    expect(linhas).toHaveLength(1);
  });
});
