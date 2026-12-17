import { describe, expect, it } from 'vitest';
import { dataCivil } from '@dape/core';
import { proporLancamento } from '@/server/ia/tools/propor-lancamento';
import type { NovaProposta } from '@/server/portas/repositorio-propostas';
import { TX, golden02 } from './apoio';

function montar() {
  const gravadas: NovaProposta[] = [];
  const dep = {
    repo: { inserir: async (_tx: unknown, p: NovaProposta) => void gravadas.push(p) },
    snapshot: { carregar: async () => ({ snapshot: golden02.snapshot, versaoDados: 1 }) },
    relogio: { hoje: () => dataCivil('2027-03-01'), agora: () => new Date('2027-03-01T12:00:00Z') },
    ids: () => 'prop-1',
  };
  return { dep, gravadas };
}
const entrada = (sobre: Record<string, unknown> = {}) => ({
  tipo: 'despesa', valor_texto: '84,90', descricao: 'Mercado', data_texto: null, meio_id: 'cc', destino_id: null,
  parcelas_texto: null, juros_texto: null, categoria: null, estorna_lancamento_id: null, vinculo_id: null, terceiro_apelido: null, ...sobre,
});

describe('propor_lancamento', () => {
  it('cria uma proposta pendente (não confirma nada) a partir do texto literal do usuário', async () => {
    const { dep, gravadas } = montar();
    const r = await proporLancamento(dep, TX, entrada());
    expect(r.erro).toBe(false);
    expect(JSON.parse(r.conteudo)).toMatchObject({ proposta_id: 'prop-1', status: 'pendente' });
    expect(gravadas).toHaveLength(1);
  });

  it('id de meio inexistente e de outro usuário dão a mesma resposta', async () => {
    const a = await proporLancamento(montar().dep, TX, entrada({ meio_id: 'nao-existe' }));
    const b = await proporLancamento(montar().dep, TX, entrada({ meio_id: 'f0000000-0000-4000-8000-0000000000ff' }));
    expect(a).toEqual(b);
  });

  it('campo user_id (ou qualquer extra) é recusado', async () => {
    const { dep, gravadas } = montar();
    const r = await proporLancamento(dep, TX, { ...entrada(), user_id: 'x' });
    expect(r.erro).toBe(true);
    expect(gravadas).toHaveLength(0);
  });
});
