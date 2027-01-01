-- T24: isolation between users, on EVERY app table, with B's claims against A's data.
begin;
select no_plan();

create schema test;
grant usage on schema test to authenticated;

-- Tries a command as the current role and returns the error SQLSTATE ('ok' if it went through).
create function test.try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end $$;

-- Rows affected by an update of an editable column (or 'without_grant' if no column is editable).
create function test.update_afeta(p_table text) returns text language plpgsql as $$
declare
  v_column text;
  v_n bigint;
begin
  select a.attname into v_column
    from pg_attribute a
   where a.attrelid = ('app.' || p_table)::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('authenticated', a.attrelid, a.attname, 'UPDATE')
   order by a.attnum limit 1;
  if v_column is null then
    return 'without_grant';
  end if;
  execute format('update app.%I set %I = %I', p_table, v_column, v_column);
  get diagnostics v_n = row_count;
  return v_n::text;
end $$;

grant execute on function test.try(text), test.update_afeta(text) to authenticated;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@test.dev'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@test.dev');

-- A's data in ALL tables ------------------------------------------------------------------------------------------
insert into app.category_ceilings (user_id, category, amount_cents) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'mercado', 100);
insert into app.consents (user_id, terms_version) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'v1');
insert into app.accounts (id, user_id, name, type) values ('c1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Conta de A', 'checking');
insert into app.reported_balances (user_id, account_id, date, amount_cents) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000001', '2027-01-01', 100);
insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values ('c2000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Cartão de A', 3, 10, 'c1000000-0000-0000-0000-000000000001');
insert into app.statements (user_id, card_id, reference_month, closes_at, due_at) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c2000000-0000-0000-0000-000000000001', '2027-03-01', '2027-03-03', '2027-03-10');
insert into app.debts (id, user_id, type, creditor) values ('c3000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'revolving', 'Banco');
insert into app.bills (id, user_id, description, amount_cents, recurrence, due_day, start_date) values ('c9000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Aluguel', 100, 'monthly', 5, '2027-01-01');
insert into app.bill_changes (user_id, bill_id, from_month, amount_cents, due_day) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c9000000-0000-0000-0000-000000000001', '2027-03-01', 200, 5);
insert into app.incomes (user_id, type, amount_cents, day, start_date, account_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'fixed', 100, 5, '2027-01-01', 'c1000000-0000-0000-0000-000000000001');
insert into app.counterparts (id, user_id, nickname) values ('c4000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Maria');
insert into app.transactions (id, user_id, type, amount_cents, total_amount_cents, date, account_id) values ('c5000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 100, 100, '2027-01-02', 'c1000000-0000-0000-0000-000000000001');
insert into app.receivables (user_id, counterpart_id, transaction_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c4000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001');
insert into app.installments (user_id, transaction_id, number, total, amount_cents, reference_month) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c5000000-0000-0000-0000-000000000001', 1, 1, 100, '2027-01-01');
insert into app.conversations (id, user_id) values ('c6000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into app.messages (user_id, conversation_id, role, text) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c6000000-0000-0000-0000-000000000001', 'user', 'oi');
insert into app.documents (id, user_id, path, mime, bytes, sha256) values ('c7000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a/1', 'application/pdf', 1, repeat('a', 64));
insert into app.batches (id, user_id, document_id, source) values ('c8000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c7000000-0000-0000-0000-000000000001', 'pdf');
insert into app.discrepancies (user_id, batch_id, amount_cents) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c8000000-0000-0000-0000-000000000001', 4700);
insert into app.proposals (user_id, data) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '{}');
insert into app.ai_usage (user_id, route, model) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'chat', 'x');
insert into app.ai_usage_monthly (user_id, month) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2027-01-01');
insert into app.idempotency_keys (user_id, key, route, status_http) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), '/x', 200);
insert into app.events (user_id, action, entity) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 'x');
insert into app.admins (user_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

-- Insert commands per table (with A's user_id and valid A parents) and B inserts pointing at A parents.
create table test.inserts (table_name text primary key, with_user_a text not null, child_of_b text);
insert into test.inserts values
  ('profiles', $$insert into app.profiles (user_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, null),
  ('preferences', $$insert into app.preferences (user_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, null),
  ('category_ceilings', $$insert into app.category_ceilings (user_id, category, amount_cents) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'lazer', 1)$$, null),
  ('consents', $$insert into app.consents (user_id, terms_version) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'v1')$$, null),
  ('accounts', $$insert into app.accounts (user_id, name, type) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 'checking')$$, null),
  ('reported_balances', $$insert into app.reported_balances (user_id, account_id, date, amount_cents) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000001', '2027-02-01', 1)$$,
     $$insert into app.reported_balances (user_id, account_id, date, amount_cents) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c1000000-0000-0000-0000-000000000001', '2027-02-01', 1)$$),
  ('cards', $$insert into app.cards (user_id, name, closing_day, due_day, payment_account_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 3, 10, 'c1000000-0000-0000-0000-000000000001')$$,
     $$insert into app.cards (user_id, name, closing_day, due_day, payment_account_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'x', 3, 10, 'c1000000-0000-0000-0000-000000000001')$$),
  ('statements', $$insert into app.statements (user_id, card_id, reference_month, closes_at, due_at) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c2000000-0000-0000-0000-000000000001', '2027-04-01', '2027-04-03', '2027-04-10')$$,
     $$insert into app.statements (user_id, card_id, reference_month, closes_at, due_at) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c2000000-0000-0000-0000-000000000001', '2027-04-01', '2027-04-03', '2027-04-10')$$),
  ('debts', $$insert into app.debts (user_id, type, creditor) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'revolving', 'x')$$, null),
  ('bills', $$insert into app.bills (user_id, description, amount_cents, recurrence, due_day, start_date) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 1, 'monthly', 5, '2027-01-01')$$,
     $$insert into app.bills (user_id, description, amount_cents, recurrence, due_day, start_date, account_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'x', 1, 'monthly', 5, '2027-01-01', 'c1000000-0000-0000-0000-000000000001')$$),
  ('bill_changes', $$insert into app.bill_changes (user_id, bill_id, from_month, amount_cents, due_day) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c9000000-0000-0000-0000-000000000001', '2027-04-01', 1, 5)$$,
     $$insert into app.bill_changes (user_id, bill_id, from_month, amount_cents, due_day) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c9000000-0000-0000-0000-000000000001', '2027-04-01', 1, 5)$$),
  ('incomes', $$insert into app.incomes (user_id, type, amount_cents, day, start_date, account_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'fixed', 1, 5, '2027-01-01', 'c1000000-0000-0000-0000-000000000001')$$,
     $$insert into app.incomes (user_id, type, amount_cents, day, start_date, account_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'fixed', 1, 5, '2027-01-01', 'c1000000-0000-0000-0000-000000000001')$$),
  ('counterparts', $$insert into app.counterparts (user_id, nickname) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x')$$, null),
  ('transactions', $$insert into app.transactions (user_id, type, amount_cents, total_amount_cents, date, account_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 1, 1, '2027-01-03', 'c1000000-0000-0000-0000-000000000001')$$,
     $$insert into app.transactions (user_id, type, amount_cents, total_amount_cents, date, account_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'expense', 1, 1, '2027-01-03', 'c1000000-0000-0000-0000-000000000001')$$),
  ('receivables', $$insert into app.receivables (user_id, counterpart_id, transaction_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c4000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001')$$,
     $$insert into app.receivables (user_id, counterpart_id, transaction_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c4000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001')$$),
  ('installments', $$insert into app.installments (user_id, transaction_id, number, total, amount_cents, reference_month) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c5000000-0000-0000-0000-000000000001', 2, 2, 1, '2027-02-01')$$,
     $$insert into app.installments (user_id, transaction_id, number, total, amount_cents, reference_month) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c5000000-0000-0000-0000-000000000001', 2, 2, 1, '2027-02-01')$$),
  ('conversations', $$insert into app.conversations (user_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, null),
  ('messages', $$insert into app.messages (user_id, conversation_id, role, text) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c6000000-0000-0000-0000-000000000001', 'user', 'x')$$,
     $$insert into app.messages (user_id, conversation_id, role, text) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c6000000-0000-0000-0000-000000000001', 'user', 'x')$$),
  ('documents', $$insert into app.documents (user_id, path, mime, bytes, sha256) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a/2', 'application/pdf', 1, repeat('b', 64))$$, null),
  ('batches', $$insert into app.batches (user_id, document_id, source) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c7000000-0000-0000-0000-000000000001', 'pdf')$$,
     $$insert into app.batches (user_id, document_id, source) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c7000000-0000-0000-0000-000000000001', 'pdf')$$),
  ('discrepancies', $$insert into app.discrepancies (user_id, batch_id, amount_cents) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c8000000-0000-0000-0000-000000000001', 1)$$,
     $$insert into app.discrepancies (user_id, batch_id, amount_cents) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c8000000-0000-0000-0000-000000000001', 1)$$),
  ('proposals', $$insert into app.proposals (user_id, data) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '{}')$$,
     $$insert into app.proposals (user_id, data, batch_id) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '{}', 'c8000000-0000-0000-0000-000000000001')$$),
  ('ai_usage', $$insert into app.ai_usage (user_id, route, model) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 'x')$$, null),
  ('ai_usage_monthly', $$insert into app.ai_usage_monthly (user_id, month) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2027-05-01')$$, null),
  ('idempotency_keys', $$insert into app.idempotency_keys (user_id, key, route, status_http) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), '/x', 200)$$, null),
  ('events', $$insert into app.events (user_id, action, entity) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 'x')$$, null),
  ('admins', $$insert into app.admins (user_id) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, null);
grant select on test.inserts to authenticated;

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p') and c.relname not in (select table_name from test.inserts)
     -- No user_id: nobody reads or writes them directly (040-waitlist.sql).
     and c.relname not in ('signup_settings', 'waitlist')
$$, 'the isolation test covers ALL app tables (a new table requires an entry in test.inserts)');

-- A sees their own data (control: the test is not vacuously true) -----------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);
select is((select count(*)::int from app.accounts), 1, 'control: A sees their own account');
select is((select count(*)::int from app.transactions), 1, 'control: A sees their own transaction');

-- Agora B ----------------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}', true);

-- select, update and delete on every catalog table
select is_empty(format('select 1 from app.%I', t.relname), format('%s: B''s select over A''s data comes back empty', t.relname))
from (select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and c.relkind in ('r', 'p') and c.relname not in ('profiles', 'preferences', 'signup_settings', 'waitlist') order by c.relname) t;

-- profiles and preferences: B only sees their own rows (created by the trigger), never A's
select is((select count(*)::int from app.profiles where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0, 'profiles: B does not see A''s row');
select is((select count(*)::int from app.preferences where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0, 'preferences: B does not see A''s row');

select ok(test.update_afeta(t.relname) in ('0', 'without_grant') or t.relname in ('profiles', 'preferences'),
  format('%s: B''s update on A''s row affects 0 rows (or there is no grant)', t.relname))
from (select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and c.relkind in ('r', 'p') order by c.relname) t;

select is(test.try(format('delete from app.%I', t.relname)), '42501', format('%s: B''s delete is denied', t.relname))
from (select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and c.relkind in ('r', 'p') order by c.relname) t;

-- insert with A's user_id is denied (RLS or privilege: both give 42501)
select is(test.try(i.with_user_a), '42501', format('%s: B''s insert with A''s user_id fails', i.table_name))
from (select table_name, with_user_a from test.inserts order by table_name) i;

-- insert of B's child pointing at A's parent fails through the composite FK (23503)
select is(test.try(i.child_of_b), '23503', format('%s: B''s insert pointing at A''s parent fails (composite FK)', i.table_name))
from (select table_name, child_of_b from test.inserts where child_of_b is not null order by table_name) i;

select * from finish();
rollback;
