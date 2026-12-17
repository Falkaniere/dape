-- T24: isolamento entre usuários, em TODA tabela de app, com as claims de B contra os dados de A.
begin;
select no_plan();

create schema teste;
grant usage on schema teste to authenticated;

-- Tenta um comando como o papel atual e devolve o SQLSTATE do erro ('ok' se passou).
create function teste.tentar(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end $$;

-- Linhas afetadas por um update de uma coluna editável (ou 'sem_grant' se nenhuma coluna é editável).
create function teste.update_afeta(p_tabela text) returns text language plpgsql as $$
declare
  v_coluna text;
  v_n bigint;
begin
  select a.attname into v_coluna
    from pg_attribute a
   where a.attrelid = ('app.' || p_tabela)::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('authenticated', a.attrelid, a.attname, 'UPDATE')
   order by a.attnum limit 1;
  if v_coluna is null then
    return 'sem_grant';
  end if;
  execute format('update app.%I set %I = %I', p_tabela, v_coluna, v_coluna);
  get diagnostics v_n = row_count;
  return v_n::text;
end $$;

grant execute on function teste.tentar(text), teste.update_afeta(text) to authenticated;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@teste.dev'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@teste.dev');

-- Dados de A em TODAS as tabelas ------------------------------------------------------------------------------
insert into app.consentimentos (user_id, versao_termo) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'v1');
insert into app.contas (id, user_id, nome, tipo) values ('c1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Conta de A', 'corrente');
insert into app.saldos_informados (user_id, conta_id, data, valor_centavos) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000001', '2027-01-01', 100);
insert into app.cartoes (id, user_id, nome, dia_fechamento, dia_vencimento, conta_pagamento_id) values ('c2000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Cartão de A', 3, 10, 'c1000000-0000-0000-0000-000000000001');
insert into app.faturas (user_id, cartao_id, competencia, fecha_em, vence_em) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c2000000-0000-0000-0000-000000000001', '2027-03-01', '2027-03-03', '2027-03-10');
insert into app.dividas (id, user_id, tipo, credor) values ('c3000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'rotativo', 'Banco');
insert into app.compromissos (user_id, descricao, valor_centavos, recorrencia, dia_vencimento, inicio) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Aluguel', 100, 'mensal', 5, '2027-01-01');
insert into app.rendas (user_id, tipo, valor_centavos, dia, inicio, conta_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'fixa', 100, 5, '2027-01-01', 'c1000000-0000-0000-0000-000000000001');
insert into app.terceiros (id, user_id, apelido) values ('c4000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Maria');
insert into app.lancamentos (id, user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id) values ('c5000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 100, 100, '2027-01-02', 'c1000000-0000-0000-0000-000000000001');
insert into app.a_receber (user_id, terceiro_id, lancamento_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c4000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001');
insert into app.parcelas (user_id, lancamento_id, numero, total, valor_centavos, competencia) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c5000000-0000-0000-0000-000000000001', 1, 1, 100, '2027-01-01');
insert into app.conversas (id, user_id) values ('c6000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into app.mensagens (user_id, conversa_id, papel, texto) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c6000000-0000-0000-0000-000000000001', 'usuario', 'oi');
insert into app.documentos (id, user_id, caminho, mime, bytes, sha256) values ('c7000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a/1', 'application/pdf', 1, repeat('a', 64));
insert into app.lotes (id, user_id, documento_id, origem) values ('c8000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c7000000-0000-0000-0000-000000000001', 'pdf');
insert into app.propostas (user_id, dados) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '{}');
insert into app.uso_ia (user_id, rota, modelo) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'chat', 'x');
insert into app.uso_ia_mensal (user_id, mes) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2027-01-01');
insert into app.idempotencia (user_id, chave, rota, status_http) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), '/x', 200);
insert into app.eventos (user_id, acao, entidade) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 'x');

-- Comandos de insert por tabela (com o user_id de A e pais válidos de A) e inserts de B apontando para pais de A.
create table teste.inserts (tabela text primary key, com_user_de_a text not null, filho_de_b text);
insert into teste.inserts values
  ('usuarios', $$insert into app.usuarios (user_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, null),
  ('preferencias', $$insert into app.preferencias (user_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, null),
  ('consentimentos', $$insert into app.consentimentos (user_id, versao_termo) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'v1')$$, null),
  ('contas', $$insert into app.contas (user_id, nome, tipo) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 'corrente')$$, null),
  ('saldos_informados', $$insert into app.saldos_informados (user_id, conta_id, data, valor_centavos) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000001', '2027-02-01', 1)$$,
     $$insert into app.saldos_informados (user_id, conta_id, data, valor_centavos) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c1000000-0000-0000-0000-000000000001', '2027-02-01', 1)$$),
  ('cartoes', $$insert into app.cartoes (user_id, nome, dia_fechamento, dia_vencimento, conta_pagamento_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 3, 10, 'c1000000-0000-0000-0000-000000000001')$$,
     $$insert into app.cartoes (user_id, nome, dia_fechamento, dia_vencimento, conta_pagamento_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'x', 3, 10, 'c1000000-0000-0000-0000-000000000001')$$),
  ('faturas', $$insert into app.faturas (user_id, cartao_id, competencia, fecha_em, vence_em) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c2000000-0000-0000-0000-000000000001', '2027-04-01', '2027-04-03', '2027-04-10')$$,
     $$insert into app.faturas (user_id, cartao_id, competencia, fecha_em, vence_em) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c2000000-0000-0000-0000-000000000001', '2027-04-01', '2027-04-03', '2027-04-10')$$),
  ('dividas', $$insert into app.dividas (user_id, tipo, credor) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'rotativo', 'x')$$, null),
  ('compromissos', $$insert into app.compromissos (user_id, descricao, valor_centavos, recorrencia, dia_vencimento, inicio) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 1, 'mensal', 5, '2027-01-01')$$,
     $$insert into app.compromissos (user_id, descricao, valor_centavos, recorrencia, dia_vencimento, inicio, conta_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'x', 1, 'mensal', 5, '2027-01-01', 'c1000000-0000-0000-0000-000000000001')$$),
  ('rendas', $$insert into app.rendas (user_id, tipo, valor_centavos, dia, inicio, conta_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'fixa', 1, 5, '2027-01-01', 'c1000000-0000-0000-0000-000000000001')$$,
     $$insert into app.rendas (user_id, tipo, valor_centavos, dia, inicio, conta_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'fixa', 1, 5, '2027-01-01', 'c1000000-0000-0000-0000-000000000001')$$),
  ('terceiros', $$insert into app.terceiros (user_id, apelido) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x')$$, null),
  ('lancamentos', $$insert into app.lancamentos (user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 1, 1, '2027-01-03', 'c1000000-0000-0000-0000-000000000001')$$,
     $$insert into app.lancamentos (user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'despesa', 1, 1, '2027-01-03', 'c1000000-0000-0000-0000-000000000001')$$),
  ('a_receber', $$insert into app.a_receber (user_id, terceiro_id, lancamento_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c4000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001')$$,
     $$insert into app.a_receber (user_id, terceiro_id, lancamento_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c4000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001')$$),
  ('parcelas', $$insert into app.parcelas (user_id, lancamento_id, numero, total, valor_centavos, competencia) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c5000000-0000-0000-0000-000000000001', 2, 2, 1, '2027-02-01')$$,
     $$insert into app.parcelas (user_id, lancamento_id, numero, total, valor_centavos, competencia) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c5000000-0000-0000-0000-000000000001', 2, 2, 1, '2027-02-01')$$),
  ('conversas', $$insert into app.conversas (user_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, null),
  ('mensagens', $$insert into app.mensagens (user_id, conversa_id, papel, texto) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c6000000-0000-0000-0000-000000000001', 'usuario', 'x')$$,
     $$insert into app.mensagens (user_id, conversa_id, papel, texto) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c6000000-0000-0000-0000-000000000001', 'usuario', 'x')$$),
  ('documentos', $$insert into app.documentos (user_id, caminho, mime, bytes, sha256) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a/2', 'application/pdf', 1, repeat('b', 64))$$, null),
  ('lotes', $$insert into app.lotes (user_id, documento_id, origem) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c7000000-0000-0000-0000-000000000001', 'pdf')$$,
     $$insert into app.lotes (user_id, documento_id, origem) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c7000000-0000-0000-0000-000000000001', 'pdf')$$),
  ('propostas', $$insert into app.propostas (user_id, dados) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '{}')$$,
     $$insert into app.propostas (user_id, dados, lote_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '{}', 'c8000000-0000-0000-0000-000000000001')$$),
  ('uso_ia', $$insert into app.uso_ia (user_id, rota, modelo) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 'x')$$, null),
  ('uso_ia_mensal', $$insert into app.uso_ia_mensal (user_id, mes) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2027-05-01')$$, null),
  ('idempotencia', $$insert into app.idempotencia (user_id, chave, rota, status_http) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), '/x', 200)$$, null),
  ('eventos', $$insert into app.eventos (user_id, acao, entidade) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 'x')$$, null);
grant select on teste.inserts to authenticated;

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p') and c.relname not in (select tabela from teste.inserts)
$$, 'o teste de isolamento cobre TODAS as tabelas de app (tabela nova exige entrada em teste.inserts)');

-- A enxerga os próprios dados (controle: o teste não é vacuamente verdadeiro) -----------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);
select is((select count(*)::int from app.contas), 1, 'controle: A enxerga a própria conta');
select is((select count(*)::int from app.lancamentos), 1, 'controle: A enxerga o próprio lançamento');

-- Agora B ----------------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}', true);

-- select, update e delete em toda tabela do catálogo
select is_empty(format('select 1 from app.%I', t.relname), format('%s: o select de B sobre dados de A volta vazio', t.relname))
from (select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and c.relkind in ('r', 'p') and c.relname not in ('usuarios', 'preferencias') order by c.relname) t;

-- usuarios e preferencias: B só enxerga as próprias linhas (criadas pelo trigger), nunca a de A
select is((select count(*)::int from app.usuarios where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0, 'usuarios: B não vê a linha de A');
select is((select count(*)::int from app.preferencias where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0, 'preferencias: B não vê a linha de A');

select ok(teste.update_afeta(t.relname) in ('0', 'sem_grant') or t.relname in ('usuarios', 'preferencias'),
  format('%s: o update de B em linha de A afeta 0 linhas (ou não há grant)', t.relname))
from (select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and c.relkind in ('r', 'p') order by c.relname) t;

select is(teste.tentar(format('delete from app.%I', t.relname)), '42501', format('%s: o delete de B é negado', t.relname))
from (select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and c.relkind in ('r', 'p') order by c.relname) t;

-- insert com o user_id de A é negado (RLS ou privilégio: ambos dão 42501)
select is(teste.tentar(i.com_user_de_a), '42501', format('%s: o insert de B com o user_id de A falha', i.tabela))
from (select tabela, com_user_de_a from teste.inserts order by tabela) i;

-- insert de filho de B apontando para pai de A falha pela FK composta (23503)
select is(teste.tentar(i.filho_de_b), '23503', format('%s: o insert de B apontando para pai de A falha (FK composta)', i.tabela))
from (select tabela, filho_de_b from teste.inserts where filho_de_b is not null order by tabela) i;

select * from finish();
rollback;
