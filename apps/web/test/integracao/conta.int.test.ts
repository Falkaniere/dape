import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { ExecutorTransacionalPostgres } from '@/server/adaptadores/db/com-transacao-do-usuario';
import { RepositorioDocumentosSql } from '@/server/adaptadores/db/repositorio-documentos-sql';
import { RepositorioExportacaoSql } from '@/server/adaptadores/db/repositorio-exportacao-sql';
import { RepositorioLancamentosDrizzle } from '@/server/adaptadores/db/repositorio-lancamentos-drizzle';
import { RepositorioOperacaoSql } from '@/server/adaptadores/db/repositorio-operacao-sql';
import { RepositorioPropostasDrizzle } from '@/server/adaptadores/db/repositorio-propostas-drizzle';
import { RepositorioSnapshotDrizzle } from '@/server/adaptadores/db/repositorio-snapshot-drizzle';
import { RepositorioUsoIaSql } from '@/server/adaptadores/db/repositorio-uso-ia-sql';
import { RepositorioConversasSql } from '@/server/adaptadores/db/repositorio-conversas-sql';
import { exportarCsvDeLancamentos, exportarJson } from '@/server/casos-de-uso/conta/exportar-dados';
import { excluirConta } from '@/server/casos-de-uso/conta/excluir-conta';
import { acertarUso, reservarUso } from '@/server/casos-de-uso/ia/controle-de-uso';
import { confirmarProposta } from '@/server/casos-de-uso/propostas/confirmar-proposta';
import { criarProposta } from '@/server/casos-de-uso/propostas/criar-proposta';
import { novoId } from '@/server/infra/ids';
import { RelogioSaoPaulo } from '@/server/infra/relogio-sao-paulo';

const A = 'ab777777-7777-4777-8777-777777777777';
const B = 'bb777777-7777-4777-8777-777777777777';
const CONTA_A = 'ca777777-0000-4000-8000-0000000000a1';
const CARTAO_A = 'ca777777-0000-4000-8000-0000000000a2';
const CONTA_B = 'ca777777-0000-4000-8000-0000000000b1';
let admin: ConexaoDb;
let executor: ExecutorTransacionalPostgres;
const relogio = new RelogioSaoPaulo(() => new Date('2099-03-01T12:00:00Z'));
const snapshot = new RepositorioSnapshotDrizzle();
const propostas = new RepositorioPropostasDrizzle();
const claims = (sub: string) => ({ sub, role: 'authenticated' as const });
const exportacao = { executor: undefined as unknown as ExecutorTransacionalPostgres, exportacao: new RepositorioExportacaoSql(), relogio };

async function semear(sub: string, meio: string, cartao: string | null, descricao: string) {
  const uso = new RepositorioUsoIaSql();
  const confirmacao = { propostas, lancamentos: new RepositorioLancamentosDrizzle(), snapshot, relogio, ids: novoId };
  await executor.comTransacaoDoUsuario(claims(sub), async (tx) => {
    const entrada = (m: string, parcelas: string | null) => ({
      tipo: 'despesa' as const, valor_texto: '100', descricao, data_texto: 'hoje', meio_id: m, destino_id: null, parcelas_texto: parcelas,
      juros_texto: null, categoria: null, estorna_lancamento_id: null, vinculo_id: null, terceiro_apelido: null,
    });
    const p1 = await criarProposta({ repo: propostas, snapshot, relogio, ids: novoId }, tx, entrada(meio, null), 'manual');
    await confirmarProposta(confirmacao, tx, p1.proposta_id, { confirmarMesmoAssim: true });
    if (cartao) {
      const p2 = await criarProposta({ repo: propostas, snapshot, relogio, ids: novoId }, tx, { ...entrada(cartao, '3x'), descricao: `${descricao} parcelado` }, 'manual');
      await confirmarProposta(confirmacao, tx, p2.proposta_id, { confirmarMesmoAssim: true });
    }
    await new RepositorioOperacaoSql().registrarEvento(tx, 'teste', 'conta', null);
    await uso.aceitarConsentimento(tx, 'v1');
    const reserva = await reservarUso({ uso, relogio }, tx, 500);
    if (reserva.ok) await acertarUso({ uso, relogio }, tx, 500, 100, { rota: 'chat', modelo: 'm', tokensEntrada: 1, tokensSaida: 1, tokensCacheEscrita: 0, tokensCacheLeitura: 0 });
    const conversas = new RepositorioConversasSql();
    const conversa = await conversas.conversaAtual(tx, novoId());
    await conversas.adicionar(tx, { id: novoId(), conversaId: conversa, papel: 'usuario', texto: `msg de ${descricao}` });
    await new RepositorioDocumentosSql().inserir(tx, { id: novoId(), caminho: `${sub}/x`, mime: 'application/pdf', bytes: 3, sha256: sub.charAt(0).repeat(64), apagarEm: new Date('2099-04-01T00:00:00Z') });
  }, { escrita: true });
}

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = criarConexao(url, 3);
  executor = new ExecutorTransacionalPostgres(criarConexao(url, 6));
  exportacao.executor = executor;
  await admin`insert into auth.users (id, email) values (${A}, 'ab7@teste.dev'), (${B}, 'bb7@teste.dev')`;
  await admin`insert into app.contas (id, user_id, nome, tipo) values (${CONTA_A}, ${A}, 'Conta A', 'corrente'), (${CONTA_B}, ${B}, 'Conta B', 'corrente')`;
  await admin`insert into app.cartoes (id, user_id, nome, dia_fechamento, dia_vencimento, conta_pagamento_id) values (${CARTAO_A}, ${A}, 'Visa A', 3, 10, ${CONTA_A})`;
  await admin`update app.preferencias set limite_ia_mensal_microusd = 1000000 where user_id in (${A}, ${B})`;
  await semear(A, CONTA_A, CARTAO_A, 'Gasto-do-A');
  await semear(B, CONTA_B, null, 'Gasto-do-B');
});
afterAll(async () => {
  await admin.end();
});

const juntar = async (g: AsyncGenerator<string>) => {
  let t = '';
  for await (const p of g) t += p;
  return t;
};

describe('exportar (integração)', () => {
  it('traz lançamentos, parcelas e cadastros do usuário, e nada de outro', async () => {
    const dados = JSON.parse(await juntar(exportarJson(exportacao, claims(A)))) as { tabelas: Record<string, Record<string, unknown>[]> };
    const t = dados.tabelas;
    expect(Object.keys(t)).toEqual(expect.arrayContaining(['contas', 'cartoes', 'lancamentos', 'parcelas', 'faturas', 'mensagens', 'documentos', 'propostas', 'preferencias']));
    expect(t['contas']?.map((c) => c['nome'])).toEqual(['Conta A']);
    expect(t['cartoes']?.map((c) => c['nome'])).toEqual(['Visa A']);
    expect(t['lancamentos']?.map((l) => l['descricao']).sort()).toEqual(['Gasto-do-A', 'Gasto-do-A parcelado']);
    expect(t['parcelas']).toHaveLength(3);
    const tudo = JSON.stringify(dados);
    expect(tudo).not.toContain('Gasto-do-B');
    expect(tudo).not.toContain('Conta B');
    for (const linhas of Object.values(t)) for (const l of linhas) if ('user_id' in l) expect(l['user_id']).toBe(A);
  });

  it('o CSV tem só os lançamentos do usuário', async () => {
    const csv = await juntar(exportarCsvDeLancamentos(exportacao, claims(A)));
    expect(csv.trimEnd().split('\n')).toHaveLength(3);
    expect(csv).toContain('Gasto-do-A parcelado');
    expect(csv).not.toContain('Gasto-do-B');
  });
});

describe('excluir conta (integração)', () => {
  const tabelasComDono = async () => (await admin`select distinct table_name as t from information_schema.columns where table_schema = 'app' and column_name = 'user_id' order by 1`).map((r) => String(r['t']));

  it('antes de excluir, o usuário A tem linhas em várias tabelas (o teste não é vazio)', async () => {
    let com = 0;
    for (const t of await tabelasComDono()) if ((await admin`select 1 from app.${admin(t)} where user_id = ${A} limit 1`).length > 0) com++;
    expect(com).toBeGreaterThanOrEqual(10);
  });

  it('depois de excluir, nenhuma linha do usuário existe em NENHUMA tabela de app (itera o catálogo); o outro usuário fica intacto', async () => {
    const removidos: string[] = [];
    const resultado = await excluirConta(
      {
        codigos: { verificar: async () => true },
        armazenamento: { apagar: async () => undefined, apagarPrefixo: async (p) => void removidos.push(p) },
        // no banco local o "auth.admin.deleteUser" é um delete em auth.users; o cascade faz o resto
        usuarios: { excluir: async (id) => void (await admin`delete from auth.users where id = ${id}`) },
        logger: { info: () => undefined, erro: () => undefined },
      },
      { ...claims(A), email: 'ab7@teste.dev' },
      { confirmacao: 'excluir', codigo: '123456' },
    );
    expect(resultado).toEqual({ tipo: 'excluida' });
    expect(removidos).toEqual([A]);

    const tabelas = await tabelasComDono();
    expect(tabelas.length).toBeGreaterThan(15);
    const restos: string[] = [];
    for (const t of tabelas) if ((await admin`select 1 from app.${admin(t)} where user_id = ${A} limit 1`).length > 0) restos.push(t);
    expect(restos).toEqual([]);

    expect(await admin`select 1 from app.lancamentos where user_id = ${B}`).toHaveLength(1);
    expect(await admin`select 1 from app.contas where user_id = ${B}`).toHaveLength(1);
  });
});
