import { describe, expect, it } from 'vitest';
import { expurgarArquivos, rodarExpurgoDiario } from '@/server/casos-de-uso/documentos/expurgar-arquivos';

const agora = new Date('2027-03-10T00:00:00Z');

function montar(falhaNoStorage = false) {
  const apagadosNoStorage: string[] = [];
  const marcados: string[] = [];
  return {
    apagadosNoStorage, marcados,
    dep: {
      expurgo: {
        vencidos: async () => [{ id: 'd1', caminho: 'u1/d1' }, { id: 'd2', caminho: 'u2/d2' }],
        marcarApagados: async (ids: readonly string[]) => void marcados.push(...ids),
        expurgarRegistros: async () => ({ mensagens: 3, propostas: 1 }),
      },
      armazenamento: {
        apagar: async (c: readonly string[]) => { if (falhaNoStorage) throw new Error('storage_500'); apagadosNoStorage.push(...c); },
        apagarPrefixo: async () => undefined,
      },
    },
  };
}

describe('expurgarArquivos', () => {
  it('apaga no Storage e só depois marca apagado_em', async () => {
    const m = montar();
    expect(await expurgarArquivos(m.dep, agora)).toEqual({ apagados: 2 });
    expect(m.apagadosNoStorage).toEqual(['u1/d1', 'u2/d2']);
    expect(m.marcados).toEqual(['d1', 'd2']);
  });

  it('falha no Storage não marca nada (tenta de novo na próxima rodada)', async () => {
    const m = montar(true);
    await expect(expurgarArquivos(m.dep, agora)).rejects.toThrow('storage_500');
    expect(m.marcados).toEqual([]);
  });

  it('sem vencidos não toca no Storage', async () => {
    const m = montar();
    m.dep.expurgo.vencidos = async () => [];
    expect(await expurgarArquivos(m.dep, agora)).toEqual({ apagados: 0 });
    expect(m.apagadosNoStorage).toEqual([]);
  });

  it('rotina diária: arquivos vencidos + retenção das tabelas', async () => {
    const m = montar();
    expect(await rodarExpurgoDiario(m.dep, agora)).toEqual({ apagados: 2, registros: { mensagens: 3, propostas: 1 } });
  });
});
