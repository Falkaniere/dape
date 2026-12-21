-- T21: identity, accounts, cards and invoices.
begin;
select plan(9);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@test.dev'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@test.dev');

select is((select count(*)::int from app.users where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 1,
  'creating a user in auth.users creates the row in users');
select is((select count(*)::int from app.preferences where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 1,
  'and the row in preferences');
select is((select limit_ai_monthly_microusd from app.preferences where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  2000000::bigint, 'the default AI limit is US$ 2 (2,000,000 micro-USD)');

insert into app.accounts (id, user_id, name, type) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Conta Itaú', 'checking');

select throws_ok(
  $$insert into app.cards (user_id, name, day_closing, day_due_date, account_payment_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Itaú', 32, 10, 'a0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'dia_fechamento 32 viola o CHECK');

select throws_ok(
  $$insert into app.balances_provided (user_id, account_id, debt_id, date, value_cents)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001',
            'd0000000-0000-0000-0000-000000000001', '2027-01-01', 1000)$$,
  '23514', null, 'a provided balance with an account and a debt at the same time fails');

select lives_ok(
  $$insert into app.balances_provided (user_id, account_id, date, value_cents)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', '2027-01-01', -5000)$$,
  'saldo informado pode ser negativo');

select throws_ok(
  $$insert into app.cards (user_id, name, day_closing, day_due_date, account_payment_id)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Cartão do B', 3, 10, 'a0000000-0000-0000-0000-000000000001')$$,
  '23503', null, 'composite FK: user B does not reference A''s account');

select throws_ok(
  $$insert into app.invoices (user_id, card_id, period, closes_at, due_at)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), '2027-03-02', '2027-03-03', '2027-03-10')$$,
  '23514', null, 'period must be day 1');

-- lock_user returns without error for the authenticated user
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);
select lives_ok($$select app.lock_user()$$, 'lock_user works for the authenticated user');

select * from finish();
rollback;
