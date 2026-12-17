-- T23: IA, documentos, operação e funções security definer.
begin;
select plan(17);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@teste.dev'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@teste.dev');
update app.preferencias set limite_ia_mensal_microusd = 1000 where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- unique (user_id, sha256)
insert into app.documentos (user_id, caminho, mime, bytes, sha256) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa/1', 'application/pdf', 10, repeat('a', 64));
select throws_ok(
  $$insert into app.documentos (user_id, caminho, mime, bytes, sha256)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa/2', 'application/pdf', 10, repeat('a', 64))$$,
  '23505', null, 'o mesmo sha256 duas vezes para o mesmo usuário viola o unique');
select lives_ok(
  $$insert into app.documentos (user_id, caminho, mime, bytes, sha256)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bbbbbbbb/1', 'application/pdf', 10, repeat('a', 64))$$,
  'o mesmo sha256 para outro usuário é permitido');
select throws_ok(
  $$insert into app.documentos (user_id, caminho, mime, bytes, sha256)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa/3', 'application/pdf', 10, 'não-é-hash')$$,
  '23514', null, 'sha256 precisa ser hexadecimal de 64 caracteres');

-- mensagens antigas e recentes para o expurgo
insert into app.conversas (id, user_id) values ('c1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into app.mensagens (user_id, conversa_id, papel, texto, criado_em) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000001', 'usuario', 'velha', now() - interval '91 days'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000001', 'usuario', 'recente', now() - interval '89 days');
insert into app.propostas (id, user_id, dados, expira_em) values
  ('b1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '{}', now() - interval '1 day'),
  ('b1000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '{}', now() + interval '1 day');

-- como usuário autenticado A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);

select is(app.reservar_custo_ia('2027-01-15', 600), true, 'a primeira reserva de 600 com limite 1000 passa');
select is(app.reservar_custo_ia('2027-01-20', 600), false, 'a segunda reserva de 600 estoura o limite e devolve false');
select is((select reservado_microusd from app.uso_ia_mensal where mes = '2027-01-01'), 600::bigint,
  'o mês é normalizado para o dia 1 e só a primeira reserva ficou');

select lives_ok($$select app.acertar_custo_ia('2027-01-10', 600, 250, '{"rota":"chat","modelo":"claude-haiku-5-5","tokens_entrada":1000,"tokens_saida":400}')$$,
  'acertar_custo_ia grava o custo real');
select results_eq(
  $$select reservado_microusd, gasto_microusd from app.uso_ia_mensal where mes = '2027-01-01'$$,
  $$values (0::bigint, 250::bigint)$$, 'o acerto libera a reserva e soma o gasto real');
select is(app.reservar_custo_ia('2027-01-10', 750), true, 'depois do acerto, 750 cabe de novo (250 + 750 = 1000)');

select throws_ok($$insert into app.uso_ia (rota, modelo) values ('chat', 'x')$$, '42501', null,
  'authenticated não faz insert direto em uso_ia');
select throws_ok($$update app.uso_ia_mensal set gasto_microusd = 0$$, '42501', null,
  'authenticated não faz update direto em uso_ia_mensal');

select lives_ok($$select app.registrar_consentimento('v1')$$, 'registrar_consentimento funciona');
select results_eq(
  $$select status_http, criada from app.registrar_idempotencia('77777777-7777-7777-7777-777777777777', '/api/x', 201, null)$$,
  $$values (201, true)$$, 'a primeira idempotência é criada');
select results_eq(
  $$select status_http, criada from app.registrar_idempotencia('77777777-7777-7777-7777-777777777777', '/api/x', 500, null)$$,
  $$values (201, false)$$, 'a segunda devolve a linha existente');

select throws_ok($$select app.expurgar_expirados()$$, '42501', null, 'authenticated não executa o expurgo');

-- expurgo pelo service_role
reset role;
set local role service_role;
select lives_ok($$select app.expurgar_expirados()$$, 'service_role executa o expurgo');
reset role;
select results_eq($$select texto from app.mensagens order by texto$$, $$values ('recente')$$,
  'o expurgo apagou a mensagem de 91 dias e manteve a de 89');

select * from finish();
rollback;
