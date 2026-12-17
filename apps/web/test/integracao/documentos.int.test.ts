import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { ExecutorTransacionalPostgres } from '@/server/adaptadores/db/com-transacao-do-usuario';
import { RepositorioDocumentosSql } from '@/server/adaptadores/db/repositorio-documentos-sql';
import { RepositorioLancamentosDrizzle } from '@/server/adaptadores/db/repositorio-lancamentos-drizzle';
import { RepositorioLotesSql } from '@/server/adaptadores/db/repositorio-lotes-sql';
import { RepositorioPropostasDrizzle } from '@/server/adaptadores/db/repositorio-propostas-drizzle';
import { RepositorioSnapshotDrizzle } from '@/server/adaptadores/db/repositorio-snapshot-drizzle';
import { RepositorioUsoIaSql } from '@/server/adaptadores/db/repositorio-uso-ia-sql';
import { decidirLote } from '@/server/casos-de-uso/documentos/decidir-lote';
import { processarDocumento } from '@/server/casos-de-uso/documentos/processar-documento';
import type { DependenciasDoProcessamento } from '@/server/casos-de-uso/documentos/processar-documento';
import { confirmarProposta } from '@/server/casos-de-uso/propostas/confirmar-proposta';
import { criarProposta } from '@/server/casos-de-uso/propostas/criar-proposta';
import { novoId } from '@/server/infra/ids';
import { RelogioSaoPaulo } from '@/server/infra/relogio-sao-paulo';
import type { RespostaIa } from '@/server/portas/cliente-ia';

const A = 'aa999999-9999-4999-8999-999999999999';
const CONTA = 'ca999999-0000-4000-8000-000000000001';
const CARTAO = 'ca999999-0000-4000-8000-000000000002';
const DOC = 'da999999-0000-4000-8000-000000000001';
const CLAIMS = { sub: A, role: 'authenticated' as const };
let admin: ConexaoDb;
let executor: ExecutorTransacionalPostgres;
let dep: DependenciasDoProcessamento;
let confirmacao: Parameters<typeof decidirLote>[0]['confirmacao'];
const relogio = new RelogioSaoPaulo(() => new Date('2099-03-01T12:00:00Z'));

const linha = (data: string, descricao: string, valor: string) => ({ data_texto: data, descricao, valor_texto: valor, natureza: 'debito', parcela_texto: null });
const fatura = {
  tipo_documento: 'fatura_cartao', emissor_texto: null, fechamento_texto: null, vencimento_texto: null, total_texto: '294,40', avisos: [],
  linhas: [linha('20/02', 'MERCADO', '84,90'), linha('22/02', 'POSTO', '200,00'), linha('25/02', 'CAFE', '9,50'), linha('26/02', 'UBER', 'uns 80')],
};
const resposta = (corpo: unknown): RespostaIa => ({
  blocos: [{ tipo: 'texto', texto: JSON.stringify(corpo) }], parou: 'fim', modelo: 'claude-sonnet-5-5', tokens: 10, uso: { entrada: 6, saida: 4, cacheEscrita: 0, cacheLeitura: 0 }, custoMicroUsd: 321,
});

const versao = () => executor.comTransacaoDoUsuario(CLAIMS, (tx) => dep.propostas.snapshot.carregar(tx)).then((r) => r.versaoDados);
const contar = async (descricao: string) => (await admin`select 1 from app.lancamentos where user_id = ${A} and descricao = ${descricao} and desfeito_em is null`).length;

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = criarConexao(url, 2);
  executor = new ExecutorTransacionalPostgres(criarConexao(url, 6));
  await admin`insert into auth.users (id, email) values (${A}, 'aa@teste.dev')`;
  await admin`insert into app.contas (id, user_id, nome, tipo) values (${CONTA}, ${A}, 'Conta A', 'corrente')`;
  await admin`insert into app.cartoes (id, user_id, nome, dia_fechamento, dia_vencimento, conta_pagamento_id) values (${CARTAO}, ${A}, 'Visa', 3, 10, ${CONTA})`;
  await admin`update app.preferencias set limite_ia_mensal_microusd = 1000000 where user_id = ${A}`;
  const snapshot = new RepositorioSnapshotDrizzle();
  const propostasRepo = new RepositorioPropostasDrizzle();
  const lancamentos = new RepositorioLancamentosDrizzle();
  const uso = new RepositorioUsoIaSql();
  const documentos = new RepositorioDocumentosSql();
  confirmacao = { propostas: propostasRepo, lancamentos, snapshot, relogio, ids: novoId };
  dep = {
    executor, documentos, lotes: new RepositorioLotesSql(), armazenamento: { baixar: async () => new TextEncoder().encode('%PDF-1.4 sintético') },
    ia: { conversar: async () => resposta(fatura) }, uso: { uso, relogio },
    propostas: { repo: propostasRepo, snapshot, relogio, ids: novoId }, ids: novoId,
  };
  await executor.comTransacaoDoUsuario(CLAIMS, (tx) => uso.aceitarConsentimento(tx, 'v1'), { escrita: true });
  await executor.comTransacaoDoUsuario(CLAIMS, (tx) => documentos.inserir(tx, { id: DOC, caminho: `${A}/${DOC}`, mime: 'application/pdf', bytes: 20, sha256: 'b'.repeat(64), apagarEm: new Date('2099-03-08T12:00:00Z') }), { escrita: true });
  // lançamento manual de R$ 84,90 em 20/02 no cartão: o MERCADO do PDF é duplicata provável dele
  await executor.comTransacaoDoUsuario(CLAIMS, async (tx) => {
    const p = await criarProposta(
      { repo: propostasRepo, snapshot, relogio, ids: novoId }, tx,
      { tipo: 'despesa', valor_texto: '84,90', descricao: 'Mercado manual', data_texto: '20/02', meio_id: CARTAO, destino_id: null, parcelas_texto: null, juros_texto: null, categoria: null, estorna_lancamento_id: null, vinculo_id: null, terceiro_apelido: null },
      'manual',
    );
    await confirmarProposta(confirmacao, tx, p.proposta_id, { confirmarMesmoAssim: false });
  }, { escrita: true });
});
afterAll(async () => {
  await admin.end();
});

describe('documento → lote → decisão (integração, IA falsa)', () => {
  it('lê a fatura, cria o lote com propostas pendentes e NÃO muda o Mapa; duplicata e "uns 80" começam desmarcadas', async () => {
    const antes = await versao();
    const r = await processarDocumento(dep, CLAIMS, 'jwt', { documentoId: DOC, meioId: CARTAO });
    expect(r.tipo).toBe('lote');
    if (r.tipo !== 'lote') return;
    expect(r.itens).toHaveLength(4);
    expect(r.itens.map((i) => i.marcadaPorPadrao)).toEqual([false, true, true, false]);
    expect(r.itens[0]?.suspeitasDuplicata).toHaveLength(1);
    expect(r.itens[3]?.status).toBe('precisa_de_dados');
    expect(r.conciliacao).toMatchObject({ tipo: 'diferenca' }); // 294,40 do total vs 84,90 + 200,00 + 9,50 + (uns 80 ilegível)
    expect(await versao()).toBe(antes);
    expect(await admin`select 1 from app.propostas where lote_id = ${r.loteId} and status = 'pendente'`).toHaveLength(4);
    expect((await admin`select status from app.documentos where id = ${DOC}`)[0]?.['status']).toBe('processado');
    const [u] = await admin`select gasto_microusd::int as g, reservado_microusd::int as r from app.uso_ia_mensal where user_id = ${A}`;
    expect(u).toEqual({ g: 321, r: 0 });

    // "Confirmar todas": só POSTO e CAFE (sem duplicata e completas); MERCADO e UBER são descartadas
    const decisao = await decidirLote({ executor, lotes: dep.lotes, confirmacao, relogio }, CLAIMS, r.loteId, { modo: 'todas' });
    expect(decisao).toEqual({ tipo: 'decidido', confirmadas: 2, descartadas: 2, naoConfirmadas: [] });
    expect(await contar('POSTO')).toBe(1);
    expect(await contar('CAFE')).toBe(1);
    expect(await contar('MERCADO')).toBe(0);
    expect(await versao()).toBeGreaterThan(antes);
    const [lote] = await admin`select decidido_em is not null as decidido from app.lotes where id = ${r.loteId}`;
    expect(lote?.['decidido']).toBe(true);
    const [d] = await admin`select apagar_em from app.documentos where id = ${DOC}`;
    expect((d?.['apagar_em'] as Date).toISOString()).toBe('2099-03-02T12:00:00.000Z');
    expect((await admin`select status::text as s from app.propostas where lote_id = ${r.loteId} order by criado_em, id`).map((x) => x['s'])).toEqual(['descartada', 'confirmada', 'confirmada', 'descartada']);
  });

  it('decidir de novo o mesmo lote não duplica nada', async () => {
    const id = String((await admin`select id from app.lotes where user_id = ${A}`)[0]?.['id']);
    const r = await decidirLote({ executor, lotes: dep.lotes, confirmacao, relogio }, CLAIMS, id, { modo: 'todas' });
    expect(r).toMatchObject({ tipo: 'decidido', confirmadas: 0, descartadas: 0 });
    expect(await contar('POSTO')).toBe(1);
  });

  it('lote de outro usuário é "não encontrado" (RLS)', async () => {
    const B = 'bb999999-9999-4999-8999-999999999999';
    await admin`insert into auth.users (id, email) values (${B}, 'bb@teste.dev')`;
    const id = String((await admin`select id from app.lotes where user_id = ${A}`)[0]?.['id']);
    const r = await decidirLote({ executor, lotes: dep.lotes, confirmacao, relogio }, { sub: B, role: 'authenticated' }, id, { modo: 'todas' });
    expect(r).toEqual({ tipo: 'nao_encontrado' });
  });
});
