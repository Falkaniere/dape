import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { centavos, projetar } from '@dape/core';
import type { Projecao } from '@dape/core';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { ExecutorTransacionalPostgres } from '@/server/adaptadores/db/com-transacao-do-usuario';
import { RepositorioSnapshotDrizzle } from '@/server/adaptadores/db/repositorio-snapshot-drizzle';

const A = 'a2222222-2222-2222-2222-222222222222';
const B = 'b2222222-2222-2222-2222-222222222222';
const CC = 'c2222222-0000-0000-0000-000000000001';
const EMPRESTIMO = 'f2222222-0000-0000-0000-000000000001';
const claims = (sub: string) => ({ sub, role: 'authenticated' as const });

let admin: ConexaoDb;
let executor: ExecutorTransacionalPostgres;
const repo = new RepositorioSnapshotDrizzle();
const carregar = (sub: string) => executor.comTransacaoDoUsuario(claims(sub), (tx) => repo.carregar(tx));

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = criarConexao(url, 2);
  executor = new ExecutorTransacionalPostgres(criarConexao(url, 5));
  await admin`insert into auth.users (id, email) values (${A}, 'a@teste.dev'), (${B}, 'b@teste.dev')`;

  // Golden sintético 01 (empréstimo no boleto) para o usuário A, via SQL.
  await admin`insert into app.contas (id, user_id, nome, tipo) values (${CC}, ${A}, 'Conta corrente', 'corrente')`;
  await admin`insert into app.saldos_informados (user_id, conta_id, data, valor_centavos) values (${A}, ${CC}, '2026-12-31', 50000)`;
  await admin`insert into app.rendas (user_id, tipo, valor_centavos, dia, inicio, conta_id) values (${A}, 'fixa', 520000, 5, '2027-01-01', ${CC})`;
  for (const [descricao, valor, dia] of [['Aluguel', 140000, 5], ['Luz e condomínio', 31000, 18], ['Internet', 10000, 21], ['Escola', 64000, 28]] as const) {
    await admin`insert into app.compromissos (user_id, descricao, valor_centavos, recorrencia, dia_vencimento, inicio) values (${A}, ${descricao}, ${valor}, 'mensal', ${dia}, '2027-01-01')`;
  }
  await admin`insert into app.lancamentos (id, user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id, parcelas)
              values (${EMPRESTIMO}, ${A}, 'despesa', 279000, 279000, '2027-01-01', ${CC}, 9)`;
  // Um único statement: a soma das parcelas é conferida no commit (constraint trigger deferido).
  const linhas = Array.from({ length: 9 }, (_, k) => ({
    user_id: A, lancamento_id: EMPRESTIMO, numero: k + 1, total: 9, valor_centavos: 31000,
    vence_em: `2027-0${k + 1}-10`, competencia: `2027-0${k + 1}-01`,
  }));
  await admin`insert into app.parcelas ${admin(linhas)}`;
  // Dados do usuário B, que nunca podem aparecer para A.
  await admin`insert into app.contas (user_id, nome, tipo) values (${B}, 'Conta de B', 'corrente')`;
});

afterAll(async () => {
  await admin.end();
});

function completa(p: Projecao) {
  if (p.tipo !== 'completa') throw new Error('incompleta');
  return p;
}

describe('RepositorioSnapshotDrizzle (integração)', () => {
  it('carregar o golden 01 e rodar projetar reproduz o esperado (caixa, posição e mês de saída)', async () => {
    const { snapshot } = await carregar(A);
    const p = completa(projetar(snapshot, '2027-01-01' as never, { gastoDiario: centavos(5000), estrategiaSobra: 'avalanche' }));
    expect(p.degraus[0]).toMatchObject({ competencia: '2027-01', caixaFimMes: 139000, posicaoFimMes: -109000 });
    expect(p.degraus[1]).toMatchObject({ competencia: '2027-02', caixaFimMes: 243000, posicaoFimMes: 26000 });
    expect(p.mesSaida).toBe('2027-02');
  });

  it('só traz os dados do usuário da transação', async () => {
    const { snapshot } = await carregar(A);
    expect(snapshot.contas.map((c) => c.nome)).toEqual(['Conta corrente']);
    const doB = await carregar(B);
    expect(doB.snapshot.contas.map((c) => c.nome)).toEqual(['Conta de B']);
    expect(doB.snapshot.lancamentos).toEqual([]);
  });

  it('converte bigint em Centavos e mapeia os campos do lançamento', async () => {
    const { snapshot } = await carregar(A);
    expect(snapshot.lancamentos).toHaveLength(1);
    expect(snapshot.lancamentos[0]).toMatchObject({ id: EMPRESTIMO, tipo: 'despesa', valor: 279000, nParcelas: 9, data: '2027-01-01' });
    expect(snapshot.parcelas).toHaveLength(9);
    expect(snapshot.parcelas[0]).toMatchObject({ numero: 1, total: 9, valor: 31000, venceEm: '2027-01-10', competencia: '2027-01' });
  });

  it('lançamento desfeito (e as parcelas dele) saem do snapshot, e a versao_dados sobe', async () => {
    const antes = await carregar(A);
    await admin`update app.lancamentos set desfeito_em = now() where id = ${EMPRESTIMO}`;
    const depois = await carregar(A);
    expect(depois.snapshot.lancamentos).toEqual([]);
    expect(depois.snapshot.parcelas).toEqual([]);
    expect(depois.versaoDados).toBeGreaterThan(antes.versaoDados);
    await admin`update app.lancamentos set desfeito_em = null where id = ${EMPRESTIMO}`;
  });

  it('conta arquivada não entra no snapshot', async () => {
    await admin`update app.contas set arquivada_em = now() where id = ${CC}`;
    expect((await carregar(A)).snapshot.contas).toEqual([]);
    await admin`update app.contas set arquivada_em = null where id = ${CC}`;
  });
});
