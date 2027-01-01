-- T24: catalog tests. They iterate over pg_class/pg_policies/pg_proc: a new table without RLS (or a definer function
-- without a fixed search_path) breaks this test without needing to edit it.
begin;
select plan(9);

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p') and not (c.relrowsecurity and c.relforcerowsecurity)
$$, 'every app table has RLS enabled AND forced');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p')
     and not exists (select 1 from pg_policies p where p.schemaname = 'app' and p.tablename = c.relname and p.cmd = 'SELECT')
$$, 'every app table has a select policy');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p')
     and has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
$$, 'anon has no privilege on app tables');

select is(has_schema_privilege('anon', 'app', 'USAGE'), false, 'anon has no USAGE on schema app');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'app' and has_function_privilege('anon', p.oid, 'EXECUTE')
$$, 'anon does not execute any app function');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'app' and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%')
$$, 'every security definer function in app has a search_path in proconfig');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'app' and p.prosecdef and pg_get_userbyid(p.proowner) <> 'app_privileged'
$$, 'every security definer function belongs to app_privileged');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p')
     and has_table_privilege('authenticated', c.oid, 'DELETE, TRUNCATE, REFERENCES, TRIGGER')
$$, 'authenticated never has delete, truncate, references or trigger on app');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p')
     -- No account behind them: one global switch, and people who have not signed up yet.
     and c.relname not in ('signup_settings', 'waitlist')
     and not exists (
       select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'user_id' and not a.attisdropped)
$$, 'every app table about a user has user_id');

select * from finish();
rollback;
