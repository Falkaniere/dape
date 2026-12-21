-- T24: immutability through column grants. Every column without an update grant gives permission denied, on every table.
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
insert into app.entries (id, user_id, type, value_cents, value_total_cents, date, account_id)
values ('c5000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 100, 100, '2027-01-02', 'c1000000-0000-0000-0000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);

select is(test.try('update app.entries set value_cents = 1'), '42501', 'entries.value_cents is immutable (permission denied for column)');
select is(test.try('update app.entries set undone_at = now()'), 'ok', 'lancamentos.undone_at pode ser preenchido (desfazer)');
select is(test.try('update app.accounts set name = name'), 'ok', 'accounts.name is editable');
select is(test.try('update app.accounts set type = type'), '42501', 'accounts.type is immutable');
select is(test.try('update app.preferences set limit_ai_monthly_microusd = 1'), '42501', 'the user does not raise their own AI limit');
select is(test.try('update app.preferences set spending_daily_cents = 100'), 'ok', 'preferences.spending_daily_cents is editable');
select is(test.try('update app.users set version_data = 0'), '42501', 'the user does not touch version_data');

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
