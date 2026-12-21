-- T22: entries, installments, commitments, debts, incomes, counterparties and receivables.
begin;
select plan(13);
insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@test.dev');
insert into app.accounts (id, user_id, name, type) values
  ('c0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Conta Itaú', 'checking'),
  ('c0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Reserva', 'reserve');
insert into app.cards (id, user_id, name, day_closing, day_due_date, account_payment_id) values
  ('d0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Itaú', 3, 10, 'c0000000-0000-0000-0000-000000000001');
insert into app.commitments (id, user_id, description, value_cents, recurrence, day_due_date, start_date) values
  ('e0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Aluguel', 140000, 'monthly', 5, '2027-01-01');

-- installments that do not add up to the total fail at commit (brought forward with SET CONSTRAINTS inside a throwaway block)
select throws_ok($x$
  do $do$
  begin
    insert into app.entries (id, user_id, type, value_cents, value_total_cents, date, account_id, installments)
    values ('f0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 20000, 20000,
            '2027-01-01', 'c0000000-0000-0000-0000-000000000001', 2);
    insert into app.installments (user_id, entry_id, number, total, value_cents, due_at, period) values
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000001', 1, 2, 10000, '2027-01-10', '2027-01-01'),
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000001', 2, 2, 9999, '2027-02-10', '2027-02-01');
    set constraints app.installments_sum immediate;
  end
  $do$
$x$, '23514', null, 'installments that do not add up to the entry total fail');

-- installments that add up to the total pass
insert into app.entries (id, user_id, type, value_cents, value_total_cents, date, account_id, installments) values
  ('f0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 20000, 20000, '2027-01-01',
   'c0000000-0000-0000-0000-000000000001', 2);
insert into app.installments (user_id, entry_id, number, total, value_cents, due_at, period) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000002', 1, 2, 10000, '2027-01-10', '2027-01-01'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'f0000000-0000-0000-0000-000000000002', 2, 2, 10000, '2027-02-10', '2027-02-01');
select lives_ok($$set constraints app.installments_sum immediate$$, 'installments that add up to the total pass');

select throws_ok(
  $$insert into app.entries (user_id, type, value_cents, value_total_cents, date)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'reversal', 1000, 1000, '2027-01-02')$$,
  '23514', null, 'a reversal without reverses_id fails');
select throws_ok(
  $$insert into app.entries (user_id, type, value_cents, value_total_cents, date, account_id, card_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 1000, 1000, '2027-01-02',
            'c0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'an expense with an account AND a card fails');
select throws_ok(
  $$insert into app.entries (user_id, type, value_cents, value_total_cents, date, account_id, account_destination_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'transfer', 1000, 1000, '2027-01-02',
            'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'a transfer to the same account fails');
select throws_ok(
  $$insert into app.entries (user_id, type, value_cents, value_total_cents, date, account_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 1000, 999, '2027-01-02', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'a total value smaller than the value fails');
select throws_ok(
  $$insert into app.entries (user_id, type, value_cents, value_total_cents, date, account_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 0, 0, '2027-01-02', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'a zero value fails (the direction comes from the type, never from the sign)');

-- unique external id per source
insert into app.entries (user_id, type, value_cents, value_total_cents, date, account_id, source, id_external) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 1000, 1000, '2027-01-02', 'c0000000-0000-0000-0000-000000000001', 'ofx', 'abc');
select throws_ok(
  $$insert into app.entries (user_id, type, value_cents, value_total_cents, date, account_id, source, id_external)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 1000, 1000, '2027-01-03', 'c0000000-0000-0000-0000-000000000001', 'ofx', 'abc')$$,
  '23505', null, 'the same external id in the same source is a duplicate');

-- paying the same commitment occurrence twice
insert into app.entries (user_id, type, value_cents, value_total_cents, date, account_id, commitment_id, period) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 140000, 140000, '2027-02-05', 'c0000000-0000-0000-0000-000000000001',
   'e0000000-0000-0000-0000-000000000001', '2027-02-01');
select throws_ok(
  $$insert into app.entries (user_id, type, value_cents, value_total_cents, date, account_id, commitment_id, period)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 140000, 140000, '2027-02-06', 'c0000000-0000-0000-0000-000000000001',
            'e0000000-0000-0000-0000-000000000001', '2027-02-01')$$,
  '23505', null, 'paying the same commitment occurrence twice violates the unique');

-- variable income needs a floor and does not accept a value
select throws_ok(
  $$insert into app.incomes (user_id, type, start_date, account_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'variable', '2027-01-01', 'c0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'a variable income without a floor fails');

-- version_data increments on every new fact
select is((select version_data from app.users where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') > 0, true,
  'version_data increments on the facts tables');
do $$
declare v_before bigint;
begin
  select version_data into v_before from app.users where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  insert into app.counterparties (user_id, nickname) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Maria');
  perform set_config('t.before', v_before::text, true);
end $$;
select is((select version_data from app.users where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  current_setting('t.before')::bigint + 1, 'um insert a mais soma exatamente 1');

-- columns outside the grant are immutable
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);
select throws_ok($$update app.entries set value_cents = 1$$, '42501', null,
  'update of value_cents on entries → permission denied');

select * from finish();
rollback;
