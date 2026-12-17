import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { ExecutorTransacionalPostgres } from '@/server/adaptadores/db/com-transacao-do-usuario';
import { RepositorioConversasSql } from '@/server/adaptadores/db/repositorio-conversas-sql';
import { RepositorioLancamentosDrizzle } from '@/server/adaptadores/db/repositorio-lancamentos-drizzle';
import { RepositorioOperacaoSql } from '@/server/adaptadores/db/repositorio-operacao-sql';
import { RepositorioPreferenciasDrizzle } from '@/server/adaptadores/db/repositorio-preferencias-drizzle';
import { RepositorioPropostasDrizzle } from '@/server/adaptadores/db/repositorio-propostas-drizzle';
import { RepositorioSnapshotDrizzle } from '@/server/adaptadores/db/repositorio-snapshot-drizzle';
import { RepositorioUsoIaSql } from '@/server/adaptadores/db/repositorio-uso-ia-sql';
import { tratarConfirmacao } from '@/server/casos-de-uso/propostas/portao-propostas';
import type { DependenciasDoPortaoDePropostas } from '@/server/casos-de-uso/propostas/portao-propostas';
import { novoId } from '@/server/infra/ids';
import { RelogioSaoPaulo } from '@/server/infra/relogio-sao-paulo';
import { conversar } from '@/server/ia/orquestrador';
import type { DependenciasDoChat } from '@/server/ia/orquestrador';
import type { ClienteIa, RespostaIa } from '@/server/portas/cliente-ia';

const A = 'a8888888-8888-4888-8888-888888888888';
const CONTA = 'c8888888-0000-4000-8000-000000000001';
const CLAIMS = { sub: A, role: 'authenticated' as const };
let admin: ConexaoDb;
let executor: ExecutorTransacionalPostgres;
let chat: DependenciasDoChat;
let propostas: DependenciasDoPortaoDePropostas;

const USO = { entrada: 100, saida: 20, cacheEscrita: 0, cacheLeitura: 0 };
const resposta = (blocos: RespostaIa['blocos'], parou: RespostaIa['parou']): RespostaIa => ({ blocos, parou, modelo: 'claude-haiku-5-5', tokens: 120, uso: USO, custoMicroUsd: 7 });
const iaDoMercado = (): ClienteIa => {
  let chamada = 0;
  return {
    conversar: async () =>
      chamada++ === 0
        ? resposta([{ tipo: 'tool_use', id: 't1', nome: 'propor_lancamento', entrada: {
            tipo: 'despesa', valor_texto: '84,90', descricao: 'Mercado', data_texto: null, meio_id: CONTA, destino_id: null, parcelas_texto: null,
            juros_texto: null, categoria: null, estorna_lancamento_id: null, vinculo_id: null, terceiro_apelido: null } }], 'tool_use')
        : resposta([{ tipo: 'texto', texto: 'Anotei Mercado de R$ 84,90 na Conta A. Está certo?' }], 'fim'),
  };
};

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = criarConexao(url, 2);
  executor = new ExecutorTransacionalPostgres(criarConexao(url, 6));
  await admin`insert into auth.users (id, email) values (${A}, 'a8@teste.dev')`;
  await admin`insert into app.contas (id, user_id, nome, tipo) values (${CONTA}, ${A}, 'Conta A', 'corrente')`;
  await admin`update app.preferencias set limite_ia_mensal_microusd = 1000000 where user_id = ${A}`;
  const relogio = new RelogioSaoPaulo(() => new Date('2027-01-05T12:00:00Z'));
  const snapshot = new RepositorioSnapshotDrizzle();
  const preferencias = new RepositorioPreferenciasDrizzle();
  const repoPropostas = new RepositorioPropostasDrizzle();
  const uso = new RepositorioUsoIaSql();
  chat = {
    executor, ia: iaDoMercado(), conversas: new RepositorioConversasSql(), uso: { uso, relogio }, ids: novoId,
    tools: { mapa: { snapshot, preferencias, relogio }, propostas: { repo: repoPropostas, snapshot, relogio, ids: novoId } },
  };
  propostas = {
    executor, verificador: { verificar: async () => CLAIMS }, operacao: new RepositorioOperacaoSql(), propostas: repoPropostas,
    lancamentos: new RepositorioLancamentosDrizzle(), snapshot, relogio, ids: novoId,
  };
});
afterAll(async () => {
  await admin.end();
});

const versao = () => executor.comTransacaoDoUsuario(CLAIMS, (tx) => propostas.snapshot.carregar(tx)).then((r) => r.versaoDados);

describe('chat (integração, IA falsa)', () => {
  it('sem aceite do termo: formulário manual e nenhuma mensagem gravada', async () => {
    const r = await conversar(chat, CLAIMS, 'mercado 84,90');
    expect(r).toMatchObject({ tipo: 'falha', motivo: 'sem_consentimento' });
    expect(await admin`select 1 from app.mensagens where user_id = ${A}`).toHaveLength(0);
  });

  it('"mercado 84,90" → proposta pendente → confirmar → o Mapa muda (versao_dados +1)', async () => {
    await executor.comTransacaoDoUsuario(CLAIMS, (tx) => chat.uso.uso.aceitarConsentimento(tx, 'v1'), { escrita: true });
    const antes = await versao();
    const r = await conversar(chat, CLAIMS, 'mercado 84,90');
    expect(r.tipo).toBe('resposta');
    if (r.tipo !== 'resposta') return;
    expect(r.texto).toContain('R$ 84,90');
    expect(r.propostaIds).toHaveLength(1);
    expect(await versao()).toBe(antes); // proposta não afeta o Mapa

    const [cartao] = await executor.comTransacaoDoUsuario(CLAIMS, (tx) => chat.conversas.propostasDasMensagens(tx, [r.mensagemDoUsuarioId]));
    expect(cartao).toMatchObject({ id: r.propostaIds[0], status: 'pendente' });
    expect(JSON.stringify(cartao?.dados)).toContain('8490');

    const confirmada = await tratarConfirmacao(propostas, { propostaId: r.propostaIds[0] as string, corpo: null, credenciais: { authorization: 'Bearer a', cookies: {} } });
    expect(confirmada.status).toBe(201);
    expect(await versao()).toBeGreaterThan(antes);

    const msgs = await admin`select papel::text as p, texto from app.mensagens where user_id = ${A} order by criado_em, id`;
    expect(msgs.map((m) => m['p'])).toEqual(['usuario', 'assistente']);
    expect(msgs[0]?.['texto']).toBe('mercado 84,90');
    const [u] = await admin`select gasto_microusd::int as g, reservado_microusd::int as r from app.uso_ia_mensal where user_id = ${A}`;
    expect(u).toEqual({ g: 14, r: 0 });
  });

  it('as últimas mensagens voltam em ordem cronológica e limitadas', async () => {
    const id = await executor.comTransacaoDoUsuario(CLAIMS, (tx) => chat.conversas.conversaAtual(tx, novoId()));
    const ultimas = await executor.comTransacaoDoUsuario(CLAIMS, (tx) => chat.conversas.ultimas(tx, id, 1));
    expect(ultimas).toHaveLength(1);
    expect(ultimas[0]?.papel).toBe('assistente');
  });
});
