import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { ExecutorTransacionalPostgres } from '@/server/adaptadores/db/com-transacao-do-usuario';
import { RepositorioCadastrosDrizzle } from '@/server/adaptadores/db/repositorio-cadastros-drizzle';
import { RepositorioOperacaoSql } from '@/server/adaptadores/db/repositorio-operacao-sql';
import { tratarCadastro } from '@/server/casos-de-uso/cadastros/tratar-cadastro';
import type { DependenciasDoPortao } from '@/server/casos-de-uso/cadastros/tratar-cadastro';
import { novoId } from '@/server/infra/ids';
import { RelogioSaoPaulo } from '@/server/infra/relogio-sao-paulo';

const A = 'a3333333-3333-4333-8333-333333333333';
const B = 'b3333333-3333-4333-8333-333333333333';
let admin: ConexaoDb;
let dep: DependenciasDoPortao;

const req = (tipo: string, corpo: Record<string, unknown>, quem = 'a') => ({
  tipo, corpo, credenciais: { authorization: `Bearer ${quem}`, cookies: {} }, chaveDoCabecalho: null,
});

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = criarConexao(url, 2);
  await admin`insert into auth.users (id, email) values (${A}, 'a3@teste.dev'), (${B}, 'b3@teste.dev')`;
  dep = {
    executor: new ExecutorTransacionalPostgres(criarConexao(url, 5)),
    verificador: { verificar: async (t) => ({ sub: t === 'a' ? A : B, role: 'authenticated' as const }) },
    relogio: new RelogioSaoPaulo(() => new Date('2027-01-05T12:00:00Z')),
    ids: novoId,
    repo: new RepositorioCadastrosDrizzle(),
    operacao: new RepositorioOperacaoSql(),
  };
});
afterAll(async () => {
  await admin.end();
});

describe('cadastros (integração)', () => {
  it('cria conta, cartão, renda, compromisso e dívida com saldo, tudo do usuário da sessão', async () => {
    const conta = await tratarCadastro(dep, req('contas', { idempotency_key: novoId(), nome: 'Itaú', tipo: 'corrente' }));
    expect(conta.status).toBe(201);
    const contaId = (conta.corpo as { id: string }).id;
    const cartao = await tratarCadastro(dep, req('cartoes', { idempotency_key: novoId(), nome: 'Itaú Visa', dia_fechamento: 3, dia_vencimento: 10, conta_pagamento_id: contaId }));
    expect(cartao.status).toBe(201);
    const renda = await tratarCadastro(dep, req('rendas', { idempotency_key: novoId(), tipo: 'fixa', valor_texto: '5.200', dia: 5, conta_id: contaId }));
    expect(renda.status).toBe(201);
    const comp = await tratarCadastro(dep, req('compromissos', { idempotency_key: novoId(), descricao: 'IPVA', valor_texto: '600', recorrencia: 'anual', dia_vencimento: 20, mes_vencimento: 3 }));
    expect(comp.status).toBe(201);
    const divida = await tratarCadastro(dep, req('dividas', { idempotency_key: novoId(), tipo: 'rotativo', credor: 'Itaú', taxa_texto: '14,5% ao mês', pagamento_planejado_texto: '300', saldo_texto: '3.000' }));
    expect(divida.status).toBe(201);
    const [{ dono, valor }] = (await admin`select user_id as dono, valor_centavos::int as valor from app.rendas where conta_id = ${contaId}`) as unknown as [{ dono: string; valor: number }];
    expect(dono).toBe(A);
    expect(valor).toBe(520000);
    const ancoras = await admin`select valor_centavos::int as v from app.saldos_informados where user_id = ${A} and divida_id is not null`;
    expect(ancoras.map((x) => x.v)).toEqual([300000]);
    const eventos = await admin`select acao from app.eventos where user_id = ${A}`;
    expect(eventos).toHaveLength(5);
  });

  it('mesma idempotency_key: mesmo id e uma linha só', async () => {
    const chave = novoId();
    const corpo = { idempotency_key: chave, nome: 'Carteira', tipo: 'dinheiro' };
    const a = await tratarCadastro(dep, req('contas', corpo));
    const b = await tratarCadastro(dep, req('contas', corpo));
    expect((b.corpo as { id: string }).id).toBe((a.corpo as { id: string }).id);
    const linhas = await admin`select 1 from app.contas where nome = 'Carteira' and user_id = ${A}`;
    expect(linhas).toHaveLength(1);
  });

  it('o usuário B não arquiva a conta de A (404, mesma resposta de id inexistente)', async () => {
    const [{ id }] = (await admin`select id from app.contas where user_id = ${A} limit 1`) as unknown as [{ id: string }];
    const r = await tratarCadastro(dep, req('arquivar', { idempotency_key: novoId(), tipo: 'conta', id }, 'b'));
    expect(r.status).toBe(404);
    const [{ arquivada }] = (await admin`select arquivada_em is not null as arquivada from app.contas where id = ${id}`) as unknown as [{ arquivada: boolean }];
    expect(arquivada).toBe(false);
  });

  it('A arquiva a própria conta', async () => {
    const [{ id }] = (await admin`select id from app.contas where user_id = ${A} and nome = 'Carteira'`) as unknown as [{ id: string }];
    const r = await tratarCadastro(dep, req('arquivar', { idempotency_key: novoId(), tipo: 'conta', id }));
    expect(r.status).toBe(201);
    const [{ arquivada }] = (await admin`select arquivada_em is not null as arquivada from app.contas where id = ${id}`) as unknown as [{ arquivada: boolean }];
    expect(arquivada).toBe(true);
  });

  it('cartão apontando para a conta de outro usuário falha (FK composta) e nada fica gravado', async () => {
    const [{ id }] = (await admin`select id from app.contas where user_id = ${A} limit 1`) as unknown as [{ id: string }];
    await expect(
      tratarCadastro(dep, req('cartoes', { idempotency_key: novoId(), nome: 'Roubado', dia_fechamento: 3, dia_vencimento: 10, conta_pagamento_id: id }, 'b')),
    ).rejects.toThrow();
    expect(await admin`select 1 from app.cartoes where nome = 'Roubado'`).toHaveLength(0);
  });
});
