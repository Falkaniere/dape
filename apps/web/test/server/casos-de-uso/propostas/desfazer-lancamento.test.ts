import { describe, expect, it } from 'vitest';
import { dataCivil } from '@dape/core';
import { desfazerLancamento } from '@/server/casos-de-uso/propostas/desfazer-lancamento';
import type { Tx } from '@/server/portas/executor-transacional';
import type { ResultadoDesfazer } from '@/server/portas/repositorio-lancamentos';

const relogio = { hoje: () => dataCivil('2027-01-05'), agora: () => new Date('2027-01-05T12:00:00Z') };
const dep = (r: ResultadoDesfazer, chamadas: Date[] = []) => ({
  relogio,
  lancamentos: {
    desfazer: async (_t: Tx, _id: string, q: Date) => (chamadas.push(q), r),
  } as never,
});

describe('desfazerLancamento', () => {
  it('repassa o instante do relógio e devolve o resultado', async () => {
    const chamadas: Date[] = [];
    expect(await desfazerLancamento(dep('desfeito', chamadas), {} as Tx, 'l1')).toBe('desfeito');
    expect(chamadas).toEqual([new Date('2027-01-05T12:00:00Z')]);
  });
  it('já desfeito e não encontrado', async () => {
    expect(await desfazerLancamento(dep('ja_desfeito'), {} as Tx, 'l1')).toBe('ja_desfeito');
    expect(await desfazerLancamento(dep('nao_encontrado'), {} as Tx, 'l1')).toBe('nao_encontrado');
  });
});
