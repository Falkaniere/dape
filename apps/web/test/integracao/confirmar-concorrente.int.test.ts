import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { ExecutorTransacionalPostgres } from '@/server/adaptadores/db/com-transacao-do-usuario';
import { RepositorioLancamentosDrizzle } from '@/server/adaptadores/db/repositorio-lancamentos-drizzle';
import { RepositorioOperacaoSql } from '@/server/adaptadores/db/repositorio-operacao-sql';
import { RepositorioPropostasDrizzle } from '@/server/adaptadores/db/repositorio-propostas-drizzle';
import { RepositorioSnapshotDrizzle } from '@/server/adaptadores/db/repositorio-snapshot-drizzle';
import { criarProposta } from '@/server/casos-de-uso/propostas/criar-proposta';
import { tratarConfirmacao, tratarDesfazer } from '@/server/casos-de-uso/propostas/portao-propostas';
import type { DependenciasDoPortaoDePropostas } from '@/server/casos-de-uso/propostas/portao-propostas';
import { novoId } from '@/server/infra/ids';
import { RelogioSaoPaulo } from '@/server/infra/relogio-sao-paulo';

const A = 'a5555555-5555-4555-8555-555555555555';
const B = 'b5555555-5555-4555-8555-555555555555';
const CONTA = 'c5555555-0000-4000-8000-000000000001';
const CARTAO = 'c5555555-0000-4000-8000-000000000002';
let admin: ConexaoDb;
let dep: DependenciasDoPortaoDePropostas;
const credA = { authorization: 'Bearer a', cookies: {} };

const entrada = (sobre: Record<string, unknown> = {}) => ({
  tipo: 'despesa' as const, valor_texto: '84,90', descricao: 'Mercado', data_texto: null, meio_id: CONTA, destino_id: null,
  parcelas_texto: null, juros_texto: null, categoria: null, estorna_lancamento_id: null, vinculo_id: null, terceiro_apelido: null, ...sobre,
});
const propor = (sobre: Record<string, unknown> = {}, sub = A) =>
  dep.executor.comTransacaoDoUsuario({ sub, role: 'authenticated' }, (tx) => criarProposta({ repo: dep.propostas, snapshot: dep.snapshot, relogio: dep.relogio, ids: dep.ids }, tx, entrada(sobre), 'chat'), { escrita: true });

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = criarConexao(url, 3);
  await admin`insert into auth.users (id, email) values (${A}, 'a5@teste.dev'), (${B}, 'b5@teste.dev')`;
  await admin`insert into app.contas (id, user_id, nome, tipo) values (${CONTA}, ${A}, 'Conta A', 'corrente')`;
  await admin`insert into app.cartoes (id, user_id, nome, dia_fechamento, dia_vencimento, conta_pagamento_id) values (${CARTAO}, ${A}, 'Visa', 3, 10, ${CONTA})`;
  dep = {
    executor: new ExecutorTransacionalPostgres(criarConexao(url, 8)),
    verificador: { verificar: async (t) => ({ sub: t === 'a' ? A : B, role: 'authenticated' as const }) },
    operacao: new RepositorioOperacaoSql(), propostas: new RepositorioPropostasDrizzle(), lancamentos: new RepositorioLancamentosDrizzle(),
    snapshot: new RepositorioSnapshotDrizzle(), relogio: new RelogioSaoPaulo(() => new Date('2027-01-05T12:00:00Z')), ids: novoId,
  };
});
afterAll(async () => {
  await admin.end();
});

const contarLancamentos = async (descricao: string) => (await admin`select 1 from app.lancamentos where user_id = ${A} and descricao = ${descricao} and desfeito_em is null`).length;

describe('confirmar e desfazer (integração)', () => {
  it('duas confirmações concorrentes da mesma proposta criam 1 lançamento', async () => {
    const p = await propor({ descricao: 'Concorrente', valor_texto: '10' });
    const confirmar = () => tratarConfirmacao(dep, { propostaId: p.proposta_id, corpo: null, credenciais: credA });
    const [a, b] = await Promise.all([confirmar(), confirmar()]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(await contarLancamentos('Concorrente')).toBe(1);
    expect(await admin`select 1 from app.eventos where user_id = ${A} and acao = 'confirmar'`).toHaveLength(1);
  });

  it('duplicata provável → 409; com confirmar_mesmo_assim → 201', async () => {
    const primeira = await propor({ descricao: 'Padaria', valor_texto: '12,50' });
    expect((await tratarConfirmacao(dep, { propostaId: primeira.proposta_id, corpo: null, credenciais: credA })).status).toBe(201);
    const segunda = await propor({ descricao: 'Padaria', valor_texto: '12,50' });
    expect(segunda.suspeitas_duplicata).toHaveLength(1);
    const bloqueada = await tratarConfirmacao(dep, { propostaId: segunda.proposta_id, corpo: null, credenciais: credA });
    expect(bloqueada.status).toBe(409);
    expect(JSON.stringify(bloqueada.corpo)).toContain('Padaria');
    expect(await contarLancamentos('Padaria')).toBe(1);
    expect((await tratarConfirmacao(dep, { propostaId: segunda.proposta_id, corpo: { confirmar_mesmo_assim: true }, credenciais: credA })).status).toBe(201);
    expect(await contarLancamentos('Padaria')).toBe(2);
  });

  it('10x no cartão: 10 parcelas e faturas criadas; desfazer remove do snapshot; desfazer 2x → 200 e 1 evento', async () => {
    const p = await propor({ descricao: 'TV', valor_texto: '1.800', meio_id: CARTAO, parcelas_texto: '10x' });
    const r = await tratarConfirmacao(dep, { propostaId: p.proposta_id, corpo: null, credenciais: credA });
    expect(r.status).toBe(201);
    const lid = (r.corpo as { lancamento_id: string }).lancamento_id;
    expect(await admin`select 1 from app.parcelas where lancamento_id = ${lid}`).toHaveLength(10);
    const faturas = await admin`select competencia::text as c from app.faturas where cartao_id = ${CARTAO} order by competencia`;
    expect(faturas[0]?.['c']).toBe('2027-02-01');
    expect(faturas).toHaveLength(10);

    const snapshotAntes = await dep.executor.comTransacaoDoUsuario({ sub: A, role: 'authenticated' }, (tx) => dep.snapshot.carregar(tx));
    expect(snapshotAntes.snapshot.lancamentos.some((l) => l.id === lid)).toBe(true);
    expect((await tratarDesfazer(dep, { lancamentoId: lid, credenciais: credA })).status).toBe(200);
    expect((await tratarDesfazer(dep, { lancamentoId: lid, credenciais: credA })).status).toBe(200);
    const depois = await dep.executor.comTransacaoDoUsuario({ sub: A, role: 'authenticated' }, (tx) => dep.snapshot.carregar(tx));
    expect(depois.snapshot.lancamentos.some((l) => l.id === lid)).toBe(false);
    expect(depois.snapshot.parcelas.some((x) => x.lancamentoId === lid)).toBe(false);
    expect(await admin`select 1 from app.eventos where user_id = ${A} and acao = 'desfazer' and entidade_id = ${lid}`).toHaveLength(1);
    expect(depois.versaoDados).toBeGreaterThan(snapshotAntes.versaoDados);
  });

  it('B não confirma nem desfaz coisas de A (404)', async () => {
    const p = await propor({ descricao: 'Privado', valor_texto: '5' });
    const credB = { authorization: 'Bearer b', cookies: {} };
    expect((await tratarConfirmacao(dep, { propostaId: p.proposta_id, corpo: null, credenciais: credB })).status).toBe(404);
    const [{ id }] = (await admin`select id from app.lancamentos where user_id = ${A} limit 1`) as unknown as [{ id: string }];
    expect((await tratarDesfazer(dep, { lancamentoId: id, credenciais: credB })).status).toBe(404);
  });

  it('terceiro: confirmar a compra cria o terceiro e o a_receber sem data', async () => {
    const p = await propor({ descricao: 'Presente', valor_texto: '200', terceiro_apelido: 'Maria' });
    await tratarConfirmacao(dep, { propostaId: p.proposta_id, corpo: null, credenciais: credA });
    const linhas = await admin`select t.apelido, ar.valor_centavos::int as valor, ar.data_combinada from app.a_receber ar join app.terceiros t on t.id = ar.terceiro_id where ar.user_id = ${A}`;
    expect(linhas).toEqual([{ apelido: 'Maria', valor: 20000, data_combinada: null }]);
  });
});
