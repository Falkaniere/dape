-- T22: transactions, installments, bills, debts, incomes, counterparts and receivables.
begin;
select plan(13);
insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@test.dev');
insert into app.accounts (id, user_id, name, type) values
  ('c0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Conta Itaú', 'checking'),
  ('c0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Reserva', 'reserve');
insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values
  ('d0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Itaú', 3, 10, 'c0000000-0000-0000-0000-000000000001');
insert into app.bills (id, user_id, description, amount_cents, recurrence, due_day, start_date) values
  ('e0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Aluguel', 140000, 'monthly', 5, '2027-01-01');

-- installments that do not add up to the total fail at commit (anticipated with SET CONSTRAINTS inside a disposable block)
select throws_ok($x$
  do $do$
  begin
    insert into app.transactions (id, user_id, type, amount_cents, total_amount_cents, date, account_id, installments)
    values ('f0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 20000, 20000,
            '2027-01-01', 'c0000000-0000-0000-0000-000000000001', 2);
    insert into app.installments (user_id, transaction_id, number, total, amount_cents, due_at, reference_month) values
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000001', 1, 2, 10000, '2027-01-10', '2027-01-01'),
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000001', 2, 2, 9999, '2027-02-10', '2027-02-01');
    set constraints app.sum_installments immediate;
  end
  $do$
$x$, '23514', null, 'installments that do not add up to the transaction total fail');

-- installments that add up to the total pass
insert into app.transactions (id, user_id, type, amount_cents, total_amount_cents, date, account_id, installments) values
  ('f0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 20000, 20000, '2027-01-01',
   'c0000000-0000-0000-0000-000000000001', 2);
insert into app.installments (user_id, transaction_id, number, total, amount_cents, due_at, reference_month) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000002', 1, 2, 10000, '2027-01-10', '2027-01-01'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000002', 2, 2, 10000, '2027-02-10', '2027-02-01');
select lives_ok($$set constraints app.sum_installments immediate$$, 'installments that add up to the total pass');

select throws_ok(
  $$insert into app.transactions (user_id, type, amount_cents, total_amount_cents, date)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'reversal', 1000, 1000, '2027-01-02')$$,
  '23514', null, 'a reversal without reversed_id fails');
select throws_ok(
  $$insert into app.transactions (user_id, type, amount_cents, total_amount_cents, date, account_id, card_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 1000, 1000, '2027-01-02',
            'c0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'an expense with account AND card fails');
select throws_ok(
  $$insert into app.transactions (user_id, type, amount_cents, total_amount_cents, date, account_id, destination_account_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'transfer', 1000, 1000, '2027-01-02',
            'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'a transfer to the same account fails');
select throws_ok(
  $$insert into app.transactions (user_id, type, amount_cents, total_amount_cents, date, account_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 1000, 999, '2027-01-02', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'a total amount smaller than the amount fails');
select throws_ok(
  $$insert into app.transactions (user_id, type, amount_cents, total_amount_cents, date, account_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 0, 0, '2027-01-02', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'a zero amount fails (the direction comes from the type, never from the sign)');

-- unique external id per source
insert into app.transactions (user_id, type, amount_cents, total_amount_cents, date, account_id, source, external_id) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 1000, 1000, '2027-01-02', 'c0000000-0000-0000-0000-000000000001', 'ofx', 'abc');
select throws_ok(
  $$insert into app.transactions (user_id, type, amount_cents, total_amount_cents, date, account_id, source, external_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 1000, 1000, '2027-01-03', 'c0000000-0000-0000-0000-000000000001', 'ofx', 'abc')$$,
  '23505', null, 'the same external id in the same source is a duplicate');

-- paying the same bill occurrence twice
insert into app.transactions (user_id, type, amount_cents, total_amount_cents, date, account_id, bill_id, reference_month) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 140000, 140000, '2027-02-05', 'c0000000-0000-0000-0000-000000000001',
   'e0000000-0000-0000-0000-000000000001', '2027-02-01');
select throws_ok(
  $$insert into app.transactions (user_id, type, amount_cents, total_amount_cents, date, account_id, bill_id, reference_month)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 140000, 140000, '2027-02-06', 'c0000000-0000-0000-0000-000000000001',
            'e0000000-0000-0000-0000-000000000001', '2027-02-01')$$,
  '23505', null, 'paying the same bill occurrence twice violates the unique');

-- variable income needs a floor and does not accept an amount
select throws_ok(
  $$insert into app.incomes (user_id, type, start_date, account_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'variable', '2027-01-01', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'variable income without a floor fails');

-- data_version increments on every new fact
select is((select data_version from app.profiles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') > 0, true,
  'data_version incrementa nas tabelas de fatos');
do $$
declare v_before bigint;
begin
  select data_version into v_before from app.profiles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  insert into app.counterparts (user_id, nickname) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Maria');
  perform set_config('t.before', v_before::text, true);
end $$;
select is((select data_version from app.profiles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  current_setting('t.before')::bigint + 1, 'one more insert adds exactly 1');

-- columns outside the grant are immutable
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);
select throws_ok($$update app.transactions set amount_cents = 1$$, '42501', null,
  'update de amount_cents em transactions → permission denied');

select * from finish();
rollback;
