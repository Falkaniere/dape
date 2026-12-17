import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { ExecutorTransacionalPostgres, sqlDe } from '@/server/adaptadores/db/com-transacao-do-usuario';

const A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const claims = (sub: string) => ({ sub, role: 'authenticated' as const });

let admin: ConexaoDb;
let executor: ExecutorTransacionalPostgres;

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = criarConexao(url, 2);
  executor = new ExecutorTransacionalPostgres(criarConexao(url, 10));
  await admin`insert into auth.users (id, email) values (${A}, 'a@teste.dev'), (${B}, 'b@teste.dev') on conflict do nothing`;
  await admin`insert into app.contas (user_id, nome, tipo) values (${A}, 'Conta de A', 'corrente'), (${B}, 'Conta de B', 'corrente')`;
  await admin`update app.preferencias set limite_ia_mensal_microusd = 1000 where user_id = ${A}`;
});

afterAll(async () => {
  await admin.end();
});

describe('comTransacaoDoUsuario (integração)', () => {
  it('com as claims de A, o select só devolve os dados de A (RLS vale na transação)', async () => {
    const nomes = await executor.comTransacaoDoUsuario(claims(A), async (tx) => {
      const linhas = await sqlDe(tx)<{ nome: string }[]>`select nome from app.contas order by nome`;
      return linhas.map((l) => l.nome);
    });
    expect(nomes).toEqual(['Conta de A']);
  });

  it('o papel é authenticated: DELETE é negado mesmo para o próprio dado', async () => {
    await expect(
      executor.comTransacaoDoUsuario(claims(A), async (tx) => sqlDe(tx)`delete from app.contas`),
    ).rejects.toThrow(/permission denied/);
  });

  it('as claims não vazam para a próxima transação da mesma conexão', async () => {
    await executor.comTransacaoDoUsuario(claims(A), async (tx) => sqlDe(tx)`select 1`);
    const [{ uid }] = (await admin`select auth.uid() as uid`) as unknown as [{ uid: string | null }];
    expect(uid).toBeNull();
  });

  it('duas transações de escrita do mesmo usuário serializam (a segunda espera)', async () => {
    let inicioDaSegunda = 0;
    let fimDaPrimeira = 0;
    const primeira = executor.comTransacaoDoUsuario(
      claims(A),
      async (tx) => {
        await sqlDe(tx)`select pg_sleep(0.4)`;
        fimDaPrimeira = Date.now();
      },
      { escrita: true },
    );
    await new Promise((r) => setTimeout(r, 100));
    const segunda = executor.comTransacaoDoUsuario(
      claims(A),
      async () => {
        inicioDaSegunda = Date.now();
      },
      { escrita: true },
    );
    await Promise.all([primeira, segunda]);
    expect(inicioDaSegunda).toBeGreaterThanOrEqual(fimDaPrimeira - 5);
  });

  it('escritas de usuários diferentes NÃO se bloqueiam', async () => {
    const t0 = Date.now();
    await Promise.all([
      executor.comTransacaoDoUsuario(claims(A), async (tx) => sqlDe(tx)`select pg_sleep(0.4)`, { escrita: true }),
      executor.comTransacaoDoUsuario(claims(B), async (tx) => sqlDe(tx)`select pg_sleep(0.4)`, { escrita: true }),
    ]);
    expect(Date.now() - t0).toBeLessThan(750);
  });

  it('reservar_custo_ia concorrente em duas conexões: só uma passa quando as duas juntas excedem o limite', async () => {
    const reservar = () =>
      executor.comTransacaoDoUsuario(claims(A), async (tx) => {
        const [linha] = await sqlDe(tx)<{ ok: boolean }[]>`select app.reservar_custo_ia('2027-02-10', 600) as ok`;
        await sqlDe(tx)`select pg_sleep(0.2)`;
        return linha?.ok;
      });
    const resultados = await Promise.all([reservar(), reservar()]);
    expect(resultados.filter(Boolean)).toHaveLength(1);
    const [{ reservado }] = (await admin`select reservado_microusd::int as reservado from app.uso_ia_mensal where user_id = ${A} and mes = '2027-02-01'`) as unknown as [{ reservado: number }];
    expect(reservado).toBe(600);
  });

  it('claims com sub inválido nunca chegam ao banco', async () => {
    await expect(executor.comTransacaoDoUsuario({ sub: "x'--", role: 'authenticated' }, async () => 1)).rejects.toThrow(/inválido/);
  });
});
