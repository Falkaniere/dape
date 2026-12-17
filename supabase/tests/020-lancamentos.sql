-- T22: lançamentos, parcelas, compromissos, dívidas, rendas, terceiros e valores a receber.
begin;
select plan(13);
insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@teste.dev');
insert into app.contas (id, user_id, nome, tipo) values
  ('c0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Conta Itaú', 'corrente'),
  ('c0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Reserva', 'reserva');
insert into app.cartoes (id, user_id, nome, dia_fechamento, dia_vencimento, conta_pagamento_id) values
  ('d0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Itaú', 3, 10, 'c0000000-0000-0000-0000-000000000001');
insert into app.compromissos (id, user_id, descricao, valor_centavos, recorrencia, dia_vencimento, inicio) values
  ('e0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Aluguel', 140000, 'mensal', 5, '2027-01-01');

-- parcelas que não somam o total falham no commit (antecipado com SET CONSTRAINTS dentro de um bloco descartável)
select throws_ok($x$
  do $do$
  begin
    insert into app.lancamentos (id, user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id, parcelas)
    values ('f0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 20000, 20000,
            '2027-01-01', 'c0000000-0000-0000-0000-000000000001', 2);
    insert into app.parcelas (user_id, lancamento_id, numero, total, valor_centavos, vence_em, competencia) values
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000001', 1, 2, 10000, '2027-01-10', '2027-01-01'),
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000001', 2, 2, 9999, '2027-02-10', '2027-02-01');
    set constraints app.parcelas_soma immediate;
  end
  $do$
$x$, '23514', null, 'parcelas que não somam o total do lançamento falham');

-- parcelas que somam o total passam
insert into app.lancamentos (id, user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id, parcelas) values
  ('f0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 20000, 20000, '2027-01-01',
   'c0000000-0000-0000-0000-000000000001', 2);
insert into app.parcelas (user_id, lancamento_id, numero, total, valor_centavos, vence_em, competencia) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000002', 1, 2, 10000, '2027-01-10', '2027-01-01'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000002', 2, 2, 10000, '2027-02-10', '2027-02-01');
select lives_ok($$set constraints app.parcelas_soma immediate$$, 'parcelas que somam o total passam');

select throws_ok(
  $$insert into app.lancamentos (user_id, tipo, valor_centavos, valor_total_centavos, data)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'estorno', 1000, 1000, '2027-01-02')$$,
  '23514', null, 'estorno sem estorna_id falha');
select throws_ok(
  $$insert into app.lancamentos (user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id, cartao_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 1000, 1000, '2027-01-02',
            'c0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'despesa com conta E cartão falha');
select throws_ok(
  $$insert into app.lancamentos (user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id, conta_destino_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'transferencia', 1000, 1000, '2027-01-02',
            'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'transferência para a mesma conta falha');
select throws_ok(
  $$insert into app.lancamentos (user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 1000, 999, '2027-01-02', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'valor total menor que o valor falha');
select throws_ok(
  $$insert into app.lancamentos (user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 0, 0, '2027-01-02', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'valor zero falha (a direção vem do tipo, nunca do sinal)');

-- id externo único por origem
insert into app.lancamentos (user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id, origem, id_externo) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 1000, 1000, '2027-01-02', 'c0000000-0000-0000-0000-000000000001', 'ofx', 'abc');
select throws_ok(
  $$insert into app.lancamentos (user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id, origem, id_externo)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 1000, 1000, '2027-01-03', 'c0000000-0000-0000-0000-000000000001', 'ofx', 'abc')$$,
  '23505', null, 'o mesmo id externo na mesma origem é duplicata');

-- pagar a mesma ocorrência de compromisso duas vezes
insert into app.lancamentos (user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id, compromisso_id, competencia) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 140000, 140000, '2027-02-05', 'c0000000-0000-0000-0000-000000000001',
   'e0000000-0000-0000-0000-000000000001', '2027-02-01');
select throws_ok(
  $$insert into app.lancamentos (user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id, compromisso_id, competencia)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 140000, 140000, '2027-02-06', 'c0000000-0000-0000-0000-000000000001',
            'e0000000-0000-0000-0000-000000000001', '2027-02-01')$$,
  '23505', null, 'pagar a mesma ocorrência de compromisso duas vezes viola o unique');

-- renda variável precisa de piso e não aceita valor
select throws_ok(
  $$insert into app.rendas (user_id, tipo, inicio, conta_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'variavel', '2027-01-01', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'renda variável sem piso falha');

-- versao_dados incrementa a cada fato novo
select is((select versao_dados from app.usuarios where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') > 0, true,
  'versao_dados incrementa nas tabelas de fatos');
do $$
declare v_antes bigint;
begin
  select versao_dados into v_antes from app.usuarios where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  insert into app.terceiros (user_id, apelido) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Maria');
  perform set_config('t.antes', v_antes::text, true);
end $$;
select is((select versao_dados from app.usuarios where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  current_setting('t.antes')::bigint + 1, 'um insert a mais soma exatamente 1');

-- colunas fora do grant são imutáveis
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);
select throws_ok($$update app.lancamentos set valor_centavos = 1$$, '42501', null,
  'update de valor_centavos em lancamentos → permission denied');

select * from finish();
rollback;
