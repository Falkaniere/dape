import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dataCivil } from '@dape/core';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { ExecutorTransacionalPostgres } from '@/server/adaptadores/db/com-transacao-do-usuario';
import { RepositorioUsoIaSql } from '@/server/adaptadores/db/repositorio-uso-ia-sql';
import { comControleDeUso } from '@/server/casos-de-uso/ia/controle-de-uso';

const A = 'a7777777-7777-4777-8777-777777777777';
let admin: ConexaoDb;
let executor: ExecutorTransacionalPostgres;
const dep = { uso: new RepositorioUsoIaSql(), relogio: { hoje: () => dataCivil('2027-03-17'), agora: () => new Date() } };
const detalhe = { rota: 'chat', modelo: 'claude-haiku-5-5', tokensEntrada: 1000, tokensSaida: 400, tokensCacheEscrita: 0, tokensCacheLeitura: 2000 };
const rodar = <T>(fn: Parameters<typeof executor.comTransacaoDoUsuario<T>>[1]) => executor.comTransacaoDoUsuario({ sub: A, role: 'authenticated' }, fn, { escrita: true });

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = criarConexao(url, 2);
  executor = new ExecutorTransacionalPostgres(criarConexao(url, 3));
  await admin`insert into auth.users (id, email) values (${A}, 'a7@teste.dev')`;
  await admin`update app.preferencias set limite_ia_mensal_microusd = 1000 where user_id = ${A}`;
});
afterAll(async () => {
  await admin.end();
});

describe('consentimento e limite de IA (integração)', () => {
  it('sem consentimento recusa e não chama a IA', async () => {
    let chamou = false;
    const r = await rodar((tx) => comControleDeUso(dep, tx, 600, async () => { chamou = true; return { valor: 1, custoRealMicrousd: 1, detalhe }; }, detalhe));
    expect(r).toEqual({ ok: false, motivo: 'sem_consentimento' });
    expect(chamou).toBe(false);
  });

  it('aceitar/revogar o termo muda o consentimento vigente', async () => {
    await rodar((tx) => dep.uso.aceitarConsentimento(tx, 'v1'));
    expect(await rodar((tx) => dep.uso.consentimentoVigente(tx, 'v1'))).toBe(true);
    expect(await rodar((tx) => dep.uso.consentimentoVigente(tx, 'v0'))).toBe(false);
    await rodar((tx) => dep.uso.revogarConsentimento(tx));
    expect(await rodar((tx) => dep.uso.consentimentoVigente(tx, 'v1'))).toBe(false);
    await rodar((tx) => dep.uso.aceitarConsentimento(tx, 'v1'));
  });

  it('reserva 600; a segunda de 600 estoura o limite de 1000 (zero chamadas); o acerto grava o custo real e libera a diferença', async () => {
    const r1 = await rodar((tx) => comControleDeUso(dep, tx, 600, async () => ({ valor: 'ok', custoRealMicrousd: 320, detalhe }), detalhe));
    expect(r1).toEqual({ ok: true, valor: 'ok' });
    const [m] = await admin`select reservado_microusd::int as r, gasto_microusd::int as g from app.uso_ia_mensal where user_id = ${A} and mes = '2027-03-01'`;
    expect(m).toEqual({ r: 0, g: 320 });
    const [u] = await admin`select custo_microusd::int as c, modelo, tokens_cache_leitura as l from app.uso_ia where user_id = ${A}`;
    expect(u).toEqual({ c: 320, modelo: 'claude-haiku-5-5', l: 2000 });

    let chamou = false;
    const r2 = await rodar((tx) => comControleDeUso(dep, tx, 800, async () => { chamou = true; return { valor: 1, custoRealMicrousd: 1, detalhe }; }, detalhe));
    expect(r2).toEqual({ ok: false, motivo: 'limite_do_mes' });
    expect(chamou).toBe(false);
  });
});
