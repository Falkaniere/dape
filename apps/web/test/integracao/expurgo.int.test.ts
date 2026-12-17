import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { ExecutorTransacionalPostgres } from '@/server/adaptadores/db/com-transacao-do-usuario';
import { RepositorioDocumentosSql } from '@/server/adaptadores/db/repositorio-documentos-sql';
import { expurgarArquivos } from '@/server/casos-de-uso/documentos/expurgar-arquivos';
import { RepositorioExpurgoSql } from '@/server/privilegiado/repositorio-expurgo-sql';

const A = 'a9999999-9999-4999-8999-999999999999';
const B = 'b9999999-9999-4999-8999-999999999999';
const AGORA = new Date('2027-03-10T12:00:00Z');
let admin: ConexaoDb;
const sha = (c: string) => c.repeat(64);

async function documento(id: string, user: string, hash: string, apagarEm: string, extra: { apagadoEm?: string } = {}) {
  await admin`insert into app.documentos (id, user_id, caminho, mime, bytes, sha256, apagar_em, apagado_em, status)
    values (${id}, ${user}, ${`${user}/${id}`}, 'application/pdf', 10, ${hash}, ${apagarEm}, ${extra.apagadoEm ?? null}, ${extra.apagadoEm ? 'apagado' : 'enviado'})`;
}
async function lote(id: string, user: string, doc: string, decididoEm: string) {
  await admin`insert into app.lotes (id, user_id, documento_id, origem, decidido_em) values (${id}, ${user}, ${doc}, 'pdf', ${decididoEm})`;
}

beforeAll(async () => {
  admin = criarConexao(process.env['DATABASE_URL_TESTE'] as string, 3);
  await admin`insert into auth.users (id, email) values (${A}, 'a9@teste.dev'), (${B}, 'b9@teste.dev')`;
  const d = (n: number) => `d9999999-0000-4000-8000-00000000000${n}`;
  await documento(d(1), A, sha('1'), '2027-03-01T00:00:00Z'); // abandonado: 7 dias passaram
  await documento(d(2), A, sha('2'), '2027-03-20T00:00:00Z'); // ainda no prazo
  await documento(d(3), B, sha('3'), '2027-03-01T00:00:00Z', { apagadoEm: '2027-03-02T00:00:00Z' }); // já apagado
  await documento(d(4), B, sha('4'), '2027-03-20T00:00:00Z'); // lote decidido há 25 h
  await lote('e9999999-0000-4000-8000-000000000004', B, d(4), '2027-03-09T10:00:00Z');
  await documento(d(5), B, sha('5'), '2027-03-20T00:00:00Z'); // lote decidido há 1 h
  await lote('e9999999-0000-4000-8000-000000000005', B, d(5), '2027-03-10T11:00:00Z');
});
afterAll(async () => {
  await admin.end();
});

describe('expurgo de arquivos (integração)', () => {
  it('só os vencidos: abandonado há 7 dias e lote decidido há mais de 24 h', async () => {
    const repo = new RepositorioExpurgoSql(admin);
    const vencidos = await repo.vencidos(AGORA);
    expect(vencidos.map((v) => v.caminho).sort()).toEqual([`${A}/d9999999-0000-4000-8000-000000000001`, `${B}/d9999999-0000-4000-8000-000000000004`]);
  });

  it('apaga no Storage (falso), marca apagado_em e não repete na próxima rodada', async () => {
    const repo = new RepositorioExpurgoSql(admin);
    const apagados: string[] = [];
    const dep = { expurgo: repo, armazenamento: { apagar: async (c: readonly string[]) => void apagados.push(...c), apagarPrefixo: async () => undefined } };
    expect(await expurgarArquivos(dep, AGORA)).toEqual({ apagados: 2 });
    const linhas = await admin`select id, status, apagado_em is not null as apagado from app.documentos where user_id in (${A}, ${B}) order by id`;
    expect(linhas.map((l) => [String(l['id']).slice(-1), l['apagado']])).toEqual([['1', true], ['2', false], ['3', true], ['4', true], ['5', false]]);
    expect(await expurgarArquivos(dep, AGORA)).toEqual({ apagados: 0 });
    expect(apagados).toHaveLength(2);
  });

  it('o repositório de documentos do usuário vê só os seus e detecta duplicata por hash', async () => {
    const executor = new ExecutorTransacionalPostgres(criarConexao(process.env['DATABASE_URL_TESTE'] as string, 2));
    const docs = new RepositorioDocumentosSql();
    const claimsA = { sub: A, role: 'authenticated' as const };
    expect(await executor.comTransacaoDoUsuario(claimsA, (tx) => docs.buscarPorHash(tx, sha('1')))).toMatchObject({ id: 'd9999999-0000-4000-8000-000000000001' });
    expect(await executor.comTransacaoDoUsuario(claimsA, (tx) => docs.buscarPorHash(tx, sha('3')))).toBeNull(); // é do B
    const novo = { id: 'd9999999-0000-4000-8000-0000000000aa', caminho: `${A}/x`, mime: 'application/pdf', bytes: 5, sha256: sha('a'), apagarEm: AGORA };
    expect(await executor.comTransacaoDoUsuario(claimsA, (tx) => docs.inserir(tx, novo), { escrita: true })).toBe(true);
    expect(await executor.comTransacaoDoUsuario(claimsA, (tx) => docs.inserir(tx, { ...novo, id: 'd9999999-0000-4000-8000-0000000000ab' }), { escrita: true })).toBe(false);
  });
});

describe('retenção e contagem de uso (integração)', () => {
  it('expurgarRegistros roda como service_role e devolve os contadores', async () => {
    const r = await new RepositorioExpurgoSql(admin).expurgarRegistros();
    expect(Object.keys(r).sort()).toEqual(['idempotencia', 'mensagens', 'propostas', 'uso_ia']);
  });

  it('usosNoUltimoMinuto conta só as linhas recentes do usuário', async () => {
    const C = 'c9999999-9999-4999-8999-999999999999';
    await admin`insert into auth.users (id, email) values (${C}, 'c9@teste.dev')`;
    await admin`insert into app.uso_ia (user_id, rota, modelo, criado_em) values (${C}, 'chat', 'm', now()), (${C}, 'chat', 'm', now() - interval '5 minutes')`;
    const executor = new ExecutorTransacionalPostgres(criarConexao(process.env['DATABASE_URL_TESTE'] as string, 2));
    const { RepositorioUsoIaSql } = await import('@/server/adaptadores/db/repositorio-uso-ia-sql');
    expect(await executor.comTransacaoDoUsuario({ sub: C, role: 'authenticated' }, (tx) => new RepositorioUsoIaSql().usosNoUltimoMinuto(tx))).toBe(1);
  });
});
