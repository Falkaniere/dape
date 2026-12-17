import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { ExecutorTransacionalPostgres } from '@/server/adaptadores/db/com-transacao-do-usuario';
import { RepositorioLancamentosDrizzle } from '@/server/adaptadores/db/repositorio-lancamentos-drizzle';
import { RepositorioOperacaoSql } from '@/server/adaptadores/db/repositorio-operacao-sql';
import { RepositorioPreferenciasDrizzle } from '@/server/adaptadores/db/repositorio-preferencias-drizzle';
import { RepositorioPropostasDrizzle } from '@/server/adaptadores/db/repositorio-propostas-drizzle';
import { RepositorioSnapshotDrizzle } from '@/server/adaptadores/db/repositorio-snapshot-drizzle';
import { tratarLancamentoManual } from '@/server/casos-de-uso/propostas/portao-lancamento-manual';
import { tratarMapa } from '@/server/casos-de-uso/portao-mapa';
import { salvarPreferenciasDoMapa } from '@/server/casos-de-uso/salvar-preferencias-do-mapa';
import { novoId } from '@/server/infra/ids';
import { RelogioSaoPaulo } from '@/server/infra/relogio-sao-paulo';

const A = 'a6666666-6666-4666-8666-666666666666';
const CONTA = 'c6666666-0000-4000-8000-000000000001';
let admin: ConexaoDb;
const cred = { authorization: 'Bearer a', cookies: {} };
const q = (s = '') => new URLSearchParams(s);

let mapa: Parameters<typeof tratarMapa>[0];
let manual: Parameters<typeof tratarLancamentoManual>[0];
let prefs: Parameters<typeof salvarPreferenciasDoMapa>[0];

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = criarConexao(url, 2);
  await admin`insert into auth.users (id, email) values (${A}, 'a6@teste.dev')`;
  await admin`insert into app.contas (id, user_id, nome, tipo) values (${CONTA}, ${A}, 'Conta', 'corrente')`;
  await admin`insert into app.saldos_informados (user_id, conta_id, data, valor_centavos) values (${A}, ${CONTA}, '2027-01-04', 100000)`;
  const executor = new ExecutorTransacionalPostgres(criarConexao(url, 5));
  const verificador = { verificar: async () => ({ sub: A, role: 'authenticated' as const }) };
  const relogio = new RelogioSaoPaulo(() => new Date('2027-01-05T15:00:00Z'));
  const snapshot = new RepositorioSnapshotDrizzle();
  const preferencias = new RepositorioPreferenciasDrizzle();
  const operacao = new RepositorioOperacaoSql();
  mapa = { executor, verificador, relogio, snapshot, preferencias };
  manual = { executor, verificador, operacao, relogio, ids: novoId, snapshot, propostas: new RepositorioPropostasDrizzle(), lancamentos: new RepositorioLancamentosDrizzle() };
  prefs = { executor, verificador, operacao, preferencias };
});
afterAll(async () => {
  await admin.end();
});

describe('GET /api/mapa (integração)', () => {
  it('304 quando nada mudou; 200 com novo ETag depois de confirmar um lançamento; preferência nova muda o ETag', async () => {
    const a = await tratarMapa(mapa, { query: q('gastoDiario=1000'), credenciais: cred, ifNoneMatch: null });
    expect(a.status).toBe(200);
    expect(a.corpo).toMatchObject({ projecao: { tipo: 'completa' } });
    const igual = await tratarMapa(mapa, { query: q('gastoDiario=1000'), credenciais: cred, ifNoneMatch: a.etag ?? null });
    expect(igual.status).toBe(304);

    const criado = await tratarLancamentoManual(manual, {
      corpo: { idempotency_key: novoId(), tipo: 'despesa', valor_texto: '50', descricao: 'Mercado', data_texto: null, meio_id: CONTA, destino_id: null, parcelas_texto: null, juros_texto: null, categoria: null, estorna_lancamento_id: null, vinculo_id: null, terceiro_apelido: null },
      credenciais: cred, chaveDoCabecalho: null,
    });
    expect(criado.status).toBe(201);
    const depois = await tratarMapa(mapa, { query: q('gastoDiario=1000'), credenciais: cred, ifNoneMatch: a.etag ?? null });
    expect(depois.status).toBe(200);
    expect(depois.etag).not.toBe(a.etag);

    const salvou = await salvarPreferenciasDoMapa(prefs, { corpo: { idempotency_key: novoId(), gasto_diario_texto: '12' }, credenciais: cred });
    expect(salvou.status).toBe(200);
    const comPref = await tratarMapa(mapa, { query: q(), credenciais: cred, ifNoneMatch: depois.etag ?? null });
    expect(comPref.status).toBe(200);
    expect((comPref.corpo as { gastoDiario: number }).gastoDiario).toBe(1200);
  });
});
