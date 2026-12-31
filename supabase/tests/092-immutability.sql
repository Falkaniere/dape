-- T24: immutability by column grants. Every column without an update grant gives permission denied, on every table.
begin;
select no_plan();

create schema test;
grant usage on schema test to authenticated;
create function test.try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end $$;
grant execute on function test.try(text) to authenticated;

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@test.dev');
insert into app.accounts (id, user_id, name, type) values ('c1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Conta de A', 'checking');
insert into app.transactions (id, user_id, type, amount_cents, total_amount_cents, date, account_id)
values ('c5000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 100, 100, '2027-01-02', 'c1000000-0000-0000-0000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);

select is(test.try('update app.transactions set amount_cents = 1'), '42501', 'transactions.amount_cents is immutable (permission denied for column)');
select is(test.try('update app.transactions set undone_at = now()'), 'ok', 'transactions.undone_at can be filled in (undo)');
select is(test.try($$update app.transactions set category = 'mercado'$$), 'ok', 'transactions.category can be changed in place');
select is(test.try('update app.transactions set date = date'), '42501', 'transactions.date is immutable');
select is(test.try($$insert into app.installments (transaction_id, number, total, amount_cents, reference_month) values ('c5000000-0000-0000-0000-000000000001', 1, 1, 100, '2027-01-01')$$), 'ok', 'the user stores an installment');
select is(test.try($$update app.installments set reference_month = '2027-02-01', statement_id = null$$), 'ok', 'an installment can go to another statement');
select is((select reference_month from app.installments), '2027-02-01'::date, 'and it did');
select is(test.try($$update app.installments set statement_id = gen_random_uuid()$$), '23503', 'only to a statement of the same user');
select is(test.try('update app.installments set amount_cents = 1'), '42501', 'installments.amount_cents is immutable');
select is(test.try($$insert into app.category_ceilings (category, amount_cents) values ('mercado', 100)$$), 'ok', 'the user creates a ceiling');
select is(test.try('update app.category_ceilings set amount_cents = null'), 'ok', 'category_ceilings.amount_cents is editable, also to remove it');
select is(test.try($$insert into app.category_ceilings (category, amount_cents) values ('mercado', 200)$$), '23505', 'one ceiling per category');
select is(test.try($$insert into app.category_ceilings (category, amount_cents) values ('lazer', 0)$$), '23514', 'a ceiling is above zero');
select is(test.try($$insert into app.category_ceilings (category) values (' x ')$$), '23514', 'a category name has no spaces around it');
select is(test.try($$insert into app.documents (id, path, mime, bytes, sha256) values ('c7000000-0000-0000-0000-000000000001', 'a/1', 'text/csv', 1, repeat('a', 64))$$), 'ok', 'the user stores a document');
select is(test.try($$insert into app.batches (id, document_id, source, document_total_cents, warnings) values ('c8000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001', 'spreadsheet', 438520, array['x'])$$), 'ok', 'a batch may come from a spreadsheet and keeps the total');
select is(test.try('update app.batches set document_total_cents = 1'), '42501', 'the total of the document is immutable');
select is(test.try($$insert into app.discrepancies (batch_id, amount_cents) values ('c8000000-0000-0000-0000-000000000001', 0)$$), '23514', 'a discrepancy of zero does not exist');
select is(test.try($$insert into app.discrepancies (batch_id, amount_cents) values ('c8000000-0000-0000-0000-000000000001', 4700)$$), 'ok', 'the user keeps a discrepancy');
select is(test.try($$insert into app.discrepancies (batch_id, amount_cents) values ('c8000000-0000-0000-0000-000000000001', 1)$$), '23505', 'one discrepancy per batch');
select is(test.try('update app.discrepancies set amount_cents = 1'), '42501', 'the amount of a discrepancy is immutable');
select is(test.try($$update app.discrepancies set status = 'resolved'$$), 'ok', 'the user solves a discrepancy');
select is(test.try($$insert into app.bills (id, description, amount_cents, recurrence, due_day, start_date) values ('c9000000-0000-0000-0000-000000000001', 'Aluguel', 100, 'monthly', 5, '2027-01-01')$$), 'ok', 'the user stores a bill');
select is(test.try($$update app.bills set description = 'Aluguel novo'$$), 'ok', 'bills.description is editable');
select is(test.try('update app.bills set amount_cents = 1'), '42501', 'the registered amount of a bill is immutable');
select is(test.try($$insert into app.bill_changes (bill_id, from_month, amount_cents, due_day) values ('c9000000-0000-0000-0000-000000000001', '2027-03-01', 200, 8)$$), 'ok', 'the user changes a bill from a month on');
select is(test.try($$insert into app.bill_changes (bill_id, from_month, amount_cents, due_day) values ('c9000000-0000-0000-0000-000000000001', '2027-03-02', 200, 8)$$), '23514', 'the month of a change is its first day');
select is(test.try($$insert into app.bill_changes (bill_id, from_month, amount_cents, due_day) values ('c9000000-0000-0000-0000-000000000001', '2027-03-01', 0, 8)$$), '23514', 'the new amount is above zero');
select is(test.try('update app.accounts set name = name'), 'ok', 'accounts.name is editable');
select is(test.try('update app.accounts set type = type'), '42501', 'accounts.type is immutable');
select is(test.try('update app.preferences set monthly_ai_limit_microusd = 1'), '42501', 'the user does not raise their own AI limit');
select is(test.try('update app.preferences set daily_spending_cents = 100'), 'ok', 'preferences.daily_spending_cents is editable');
select is(test.try('update app.profiles set data_version = 0'), '42501', 'the user does not touch data_version');

-- Every column without an update grant, on every table, is denied (includes user_id).
select is(
  test.try(format('update app.%I set %I = %I', c.relname, a.attname, a.attname)), '42501',
  format('%s.%s is immutable', c.relname, a.attname))
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
where n.nspname = 'app' and c.relkind in ('r', 'p')
  and not has_column_privilege('authenticated', c.oid, a.attname, 'UPDATE')
order by c.relname, a.attnum;

select * from finish();
rollback;
