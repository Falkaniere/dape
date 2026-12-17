-- T21: identidade, contas, cartões e faturas.
begin;
select plan(9);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@teste.dev'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@teste.dev');

select is((select count(*)::int from app.usuarios where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 1,
  'criar um usuário em auth.users cria a linha em usuarios');
select is((select count(*)::int from app.preferencias where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 1,
  'e a linha em preferencias');
select is((select limite_ia_mensal_microusd from app.preferencias where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  2000000::bigint, 'o limite padrão de IA é US$ 2 (2.000.000 micro-US$)');

insert into app.contas (id, user_id, nome, tipo) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Conta Itaú', 'corrente');

select throws_ok(
  $$insert into app.cartoes (user_id, nome, dia_fechamento, dia_vencimento, conta_pagamento_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Itaú', 32, 10, 'a0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'dia_fechamento 32 viola o CHECK');

select throws_ok(
  $$insert into app.saldos_informados (user_id, conta_id, divida_id, data, valor_centavos)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001',
            'd0000000-0000-0000-0000-000000000001', '2027-01-01', 1000)$$,
  '23514', null, 'saldo informado com conta e dívida ao mesmo tempo falha');

select lives_ok(
  $$insert into app.saldos_informados (user_id, conta_id, data, valor_centavos)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', '2027-01-01', -5000)$$,
  'saldo informado pode ser negativo');

select throws_ok(
  $$insert into app.cartoes (user_id, nome, dia_fechamento, dia_vencimento, conta_pagamento_id)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Cartão do B', 3, 10, 'a0000000-0000-0000-0000-000000000001')$$,
  '23503', null, 'FK composta: o usuário B não referencia a conta de A');

select throws_ok(
  $$insert into app.faturas (user_id, cartao_id, competencia, fecha_em, vence_em)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), '2027-03-02', '2027-03-03', '2027-03-10')$$,
  '23514', null, 'competência precisa ser o dia 1');

-- travar_usuario devolve sem erro para o usuário autenticado
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);
select lives_ok($$select app.travar_usuario()$$, 'travar_usuario funciona para o usuário autenticado');

select * from finish();
rollback;
