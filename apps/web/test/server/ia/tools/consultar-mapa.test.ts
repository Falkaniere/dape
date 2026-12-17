import { describe, expect, it } from 'vitest';
import { consultarMapa } from '@/server/ia/tools/consultar-mapa';
import { TX, dependenciasSomenteLeitura, golden01 } from './apoio';

const nulos = { competencia_texto: null, data_alvo_texto: null };

describe('consultar_mapa', () => {
  const { dep, chamadas } = dependenciasSomenteLeitura(golden01.snapshot, golden01.hoje);

  it('resumo traz a frase do core com o mês de saída do golden 01', async () => {
    const r = await consultarMapa(dep, TX, { pergunta: 'resumo', ...nulos });
    expect(r.erro).toBe(false);
    expect(r.conteudo).toContain('Você sai do buraco em fevereiro de 2027');
    expect(chamadas.escritas).toBe(0);
  });

  it('gasto_para_data devolve o gasto do core (R$ 54,40 para fev/2027)', async () => {
    const r = await consultarMapa(dep, TX, { pergunta: 'gasto_para_data', competencia_texto: null, data_alvo_texto: '02/2027' });
    expect(r.conteudo).toContain('fevereiro de 2027');
    expect(r.conteudo).toMatch(/54,40/);
  });

  it('gasto_para_data sem data pede a data com instrução curta', async () => {
    const r = await consultarMapa(dep, TX, { pergunta: 'gasto_para_data', ...nulos });
    expect(r.erro).toBe(true);
  });

  it('caixa_do_mes lê o degrau do mês pedido', async () => {
    const r = await consultarMapa(dep, TX, { pergunta: 'caixa_do_mes', competencia_texto: '2027-01', data_alvo_texto: null });
    expect(r.erro).toBe(false);
    expect(r.conteudo).toMatch(/No fim de janeiro de 2027, o caixa é R\$/);
  });

  it('caixa_do_mes sem mês entendido é erro com instrução', async () => {
    const r = await consultarMapa(dep, TX, { pergunta: 'caixa_do_mes', ...nulos });
    expect(r.erro).toBe(true);
  });

  it('gasto_diario e dividas respondem com frases do código', async () => {
    expect((await consultarMapa(dep, TX, { pergunta: 'gasto_diario', ...nulos })).conteudo).toMatch(/R\$ 50,00/);
    expect((await consultarMapa(dep, TX, { pergunta: 'dividas', ...nulos })).conteudo).toMatch(/para dívidas/);
  });

  it('entrada inválida volta como erro', async () => {
    expect((await consultarMapa(dep, TX, { pergunta: 'nada' })).erro).toBe(true);
  });
});
