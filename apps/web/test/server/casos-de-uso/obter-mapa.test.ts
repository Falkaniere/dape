import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { centavos, competencia } from '@dape/core';
import { esquemaGolden } from '../../../../../packages/core/test/golden/formato';
import { obterMapa } from '@/server/casos-de-uso/obter-mapa';
import type { DependenciasDoMapa } from '@/server/casos-de-uso/obter-mapa';
import type { Tx } from '@/server/portas/executor-transacional';

const golden = esquemaGolden.parse(JSON.parse(readFileSync(resolve(__dirname, '../../../../../packages/core/test/golden/sinteticos/01-emprestimo-boleto.json'), 'utf8')));

function montar(versao = 1, prefs = { estrategiaSobra: 'avalanche' as const, gastoDiario: centavos(5000), dataAlvo: null as never }) {
  const chamadas = { carregar: 0 };
  const dep: DependenciasDoMapa = {
    snapshot: {
      versaoDados: async () => versao,
      carregar: async () => (chamadas.carregar++, { snapshot: golden.snapshot, versaoDados: versao }),
    },
    preferencias: { carregar: async () => prefs, salvar: async () => undefined },
    relogio: { hoje: () => golden.hoje, agora: () => new Date() },
  };
  return { dep, chamadas };
}
const consulta = (sobre = {}) => ({ modo: 'gasto' as const, gastoDiario: null, alvo: null, ifNoneMatch: null, ...sobre });
const TX = {} as Tx;

describe('obterMapa', () => {
  it('modo gasto: projeta com o gasto das preferências e devolve o mês de saída do golden 01', async () => {
    const r = await obterMapa(montar().dep, TX, consulta());
    expect(r.tipo).toBe('ok');
    if (r.tipo !== 'ok') return;
    expect(r.corpo.projecao).toMatchObject({ tipo: 'completa', mesSaida: '2027-02' });
    expect(r.corpo.gastoDiario).toBe(5000);
    expect(r.etag).toMatch(/^W\/"1-[0-9a-f]{16}"$/);
  });

  it('mesma versão e mesmos parâmetros → 304 sem carregar o snapshot nem rodar o core', async () => {
    const m = montar();
    const primeira = await obterMapa(m.dep, TX, consulta());
    expect(m.chamadas.carregar).toBe(1);
    const segunda = await obterMapa(m.dep, TX, consulta({ ifNoneMatch: primeira.etag }));
    expect(segunda).toEqual({ tipo: 'nao_modificado', etag: primeira.etag });
    expect(m.chamadas.carregar).toBe(1);
  });

  it('versão nova ou parâmetro novo → ETag novo e 200', async () => {
    const a = await obterMapa(montar(1).dep, TX, consulta());
    const novaVersao = await obterMapa(montar(2).dep, TX, consulta({ ifNoneMatch: a.etag }));
    expect(novaVersao.tipo).toBe('ok');
    expect(novaVersao.etag).not.toBe(a.etag);
    const outroGasto = await obterMapa(montar(1).dep, TX, consulta({ gastoDiario: centavos(1000), ifNoneMatch: a.etag }));
    expect(outroGasto.tipo).toBe('ok');
    expect(outroGasto.etag).not.toBe(a.etag);
  });

  it('modo data com alvo 2027-02 devolve o gasto de gastoDiarioParaData (5440)', async () => {
    const r = await obterMapa(montar().dep, TX, consulta({ modo: 'data', alvo: competencia('2027-02') }));
    if (r.tipo !== 'ok') throw new Error('esperava ok');
    expect(r.corpo).toMatchObject({ gastoDiario: 5440, alvoImpossivel: false });
    expect(r.corpo.projecao).toMatchObject({ tipo: 'completa', mesSaida: '2027-02' });
  });

  it('alvo impossível é sinalizado, sem data falsa', async () => {
    const r = await obterMapa(montar().dep, TX, consulta({ modo: 'data', alvo: competencia('2026-12') }));
    if (r.tipo !== 'ok') throw new Error('esperava ok');
    expect(r.corpo).toMatchObject({ alvoImpossivel: true, gastoDiario: null });
  });

  it('dados incompletos → 200 com as pendências (a UI pergunta)', async () => {
    const m = montar();
    const vazio = { ...golden.snapshot, saldosInformados: [] };
    m.dep.snapshot.carregar = async () => ({ snapshot: vazio, versaoDados: 1 });
    const r = await obterMapa(m.dep, TX, consulta());
    if (r.tipo !== 'ok') throw new Error('esperava ok');
    expect(r.corpo.projecao).toMatchObject({ tipo: 'incompleta', pendencias: [{ tipo: 'conta_sem_saldo' }] });
  });
});
