import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { ExecutorTransacionalPostgres } from '@/server/adaptadores/db/com-transacao-do-usuario';
import { RepositorioPropostasDrizzle } from '@/server/adaptadores/db/repositorio-propostas-drizzle';
import { RepositorioSnapshotDrizzle } from '@/server/adaptadores/db/repositorio-snapshot-drizzle';
import { criarProposta } from '@/server/casos-de-uso/propostas/criar-proposta';
import { novoId } from '@/server/infra/ids';
import { RelogioSaoPaulo } from '@/server/infra/relogio-sao-paulo';

const A = 'a4444444-4444-4444-8444-444444444444';
const B = 'b4444444-4444-4444-8444-444444444444';
const CONTA_A = 'c4444444-0000-4000-8000-000000000001';
let admin: ConexaoDb;
let executor: ExecutorTransacionalPostgres;
const dep = () => ({
  repo: new RepositorioPropostasDrizzle(), snapshot: new RepositorioSnapshotDrizzle(),
  relogio: new RelogioSaoPaulo(() => new Date('2027-01-05T12:00:00Z')), ids: novoId,
});

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = criarConexao(url, 2);
  executor = new ExecutorTransacionalPostgres(criarConexao(url, 3));
  await admin`insert into auth.users (id, email) values (${A}, 'a4@teste.dev'), (${B}, 'b4@teste.dev')`;
  await admin`insert into app.contas (id, user_id, nome, tipo) values (${CONTA_A}, ${A}, 'Conta A', 'corrente')`;
});
afterAll(async () => {
  await admin.end();
});

const entrada = (meio: string) => ({
  tipo: 'despesa' as const, valor_texto: '84,90', descricao: 'Mercado', data_texto: null, meio_id: meio, destino_id: null,
  parcelas_texto: null, juros_texto: null, categoria: null, estorna_lancamento_id: null, vinculo_id: null, terceiro_apelido: null,
});

describe('criarProposta (integração)', () => {
  it('grava a proposta pendente do usuário da sessão, sem afetar lançamentos nem versao_dados', async () => {
    const [{ antes }] = (await admin`select versao_dados::int as antes from app.usuarios where user_id = ${A}`) as unknown as [{ antes: number }];
    const r = await executor.comTransacaoDoUsuario({ sub: A, role: 'authenticated' }, (tx) => criarProposta(dep(), tx, entrada(CONTA_A), 'chat'), { escrita: true });
    expect(r.status).toBe('pendente');
    const [linha] = await admin`select user_id, status, dados from app.propostas where id = ${r.proposta_id}`;
    expect(linha).toMatchObject({ user_id: A, status: 'pendente' });
    expect((linha as { dados: { valor: number } }).dados.valor).toBe(8490);
    expect(await admin`select 1 from app.lancamentos where user_id = ${A}`).toHaveLength(0);
    const [{ depois }] = (await admin`select versao_dados::int as depois from app.usuarios where user_id = ${A}`) as unknown as [{ depois: number }];
    expect(depois).toBe(antes);
  });

  it('o usuário B usando a conta de A recebe a mesma resposta de id inexistente', async () => {
    const r = await executor.comTransacaoDoUsuario({ sub: B, role: 'authenticated' }, (tx) => criarProposta(dep(), tx, entrada(CONTA_A), 'chat'), { escrita: true });
    expect(r.status).toBe('precisa_de_dados');
    expect(r.faltando).toEqual([{ campo: 'meio', pergunta: 'Foi em qual conta ou cartão?' }]);
  });
});
