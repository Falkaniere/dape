-- T23: AI, documents, operations and security definer functions.
begin;
select plan(17);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@test.dev'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@test.dev');
update app.preferences set monthly_ai_limit_microusd = 1000 where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- unique (user_id, sha256)
insert into app.documents (user_id, path, mime, bytes, sha256) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa/1', 'application/pdf', 10, repeat('a', 64));
select throws_ok(
  $$insert into app.documents (user_id, path, mime, bytes, sha256)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa/2', 'application/pdf', 10, repeat('a', 64))$$,
  '23505', null, 'the same sha256 twice for the same user violates the unique');
select lives_ok(
  $$insert into app.documents (user_id, path, mime, bytes, sha256)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bbbbbbbb/1', 'application/pdf', 10, repeat('a', 64))$$,
  'the same sha256 for another user is allowed');
select throws_ok(
  $$insert into app.documents (user_id, path, mime, bytes, sha256)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa/3', 'application/pdf', 10, 'not-a-hash')$$,
  '23514', null, 'sha256 must be 64 hexadecimal characters');

-- old and recent messages for the purge
insert into app.conversations (id, user_id) values ('c1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into app.messages (user_id, conversation_id, role, text, created_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000001', 'user', 'velha', now() - interval '91 days'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000001', 'user', 'recente', now() - interval '89 days');
insert into app.proposals (id, user_id, data, expires_at) values
  ('b1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '{}', now() - interval '1 day'),
  ('b1000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '{}', now() + interval '1 day');

-- as authenticated user A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);

select is(app.reserve_ai_cost('2027-01-15', 600), true, 'the first reservation of 600 with a limit of 1000 passes');
select is(app.reserve_ai_cost('2027-01-20', 600), false, 'the second reservation of 600 exceeds the limit and returns false');
select is((select reserved_microusd from app.ai_usage_monthly where month = '2027-01-01'), 600::bigint,
  'the month is normalized to day 1 and only the first reservation stuck');

select lives_ok($$select app.settle_ai_cost('2027-01-10', 600, 250, '{"rota":"chat","modelo":"claude-haiku-5-5","tokens_input":1000,"tokens_output":400}')$$,
  'settle_ai_cost grava o custo real');
select results_eq(
  $$select reserved_microusd, spending_microusd from app.ai_usage_monthly where month = '2027-01-01'$$,
  $$values (0::bigint, 250::bigint)$$, 'o acerto libera a reserva e soma o gasto real');
select is(app.reserve_ai_cost('2027-01-10', 750), true, 'after settlement, 750 fits again (250 + 750 = 1000)');

select throws_ok($$insert into app.ai_usage (route, model) values ('chat', 'x')$$, '42501', null,
  'authenticated does not insert directly into ai_usage');
select throws_ok($$update app.ai_usage_monthly set spending_microusd = 0$$, '42501', null,
  'authenticated does not update ai_usage_monthly directly');

select lives_ok($$select app.record_consent('v1')$$, 'record_consent funciona');
select results_eq(
  $$select status_http, created from app.record_idempotency('77777777-7777-7777-7777-777777777777', '/api/x', 201, null)$$,
  $$values (201, true)$$, 'the first idempotency record is created');
select results_eq(
  $$select status_http, created from app.record_idempotency('77777777-7777-7777-7777-777777777777', '/api/x', 500, null)$$,
  $$values (201, false)$$, 'the second returns the existing row');

select throws_ok($$select app.purge_expired()$$, '42501', null, 'authenticated does not run the purge');

-- purge by service_role
reset role;
set local role service_role;
select lives_ok($$select app.purge_expired()$$, 'service_role runs the purge');
reset role;
select results_eq($$select text from app.messages order by text$$, $$values ('recente')$$,
  'the purge deleted the 91-day-old message and kept the 89-day-old one');

select * from finish();
rollback;
