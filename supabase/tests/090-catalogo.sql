-- T24: testes de catálogo. Iteram sobre pg_class/pg_policies/pg_proc: uma tabela nova sem RLS (ou uma função definer
-- sem search_path fixo) quebra este teste sem precisar editá-lo.
begin;
select plan(9);

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p') and not (c.relrowsecurity and c.relforcerowsecurity)
$$, 'toda tabela de app tem RLS habilitada E forçada');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p')
     and not exists (select 1 from pg_policies p where p.schemaname = 'app' and p.tablename = c.relname and p.cmd = 'SELECT')
$$, 'toda tabela de app tem policy de select');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p')
     and has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
$$, 'anon não tem nenhum privilégio em tabelas de app');

select is(has_schema_privilege('anon', 'app', 'USAGE'), false, 'anon não tem USAGE no schema app');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'app' and has_function_privilege('anon', p.oid, 'EXECUTE')
$$, 'anon não executa nenhuma função de app');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'app' and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%')
$$, 'toda função security definer de app tem search_path em proconfig');

select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'app' and p.prosecdef and pg_get_userbyid(p.proowner) <> 'app_privilegiado'
$$, 'toda função security definer pertence a app_privilegiado');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p')
     and has_table_privilege('authenticated', c.oid, 'DELETE, TRUNCATE, REFERENCES, TRIGGER')
$$, 'authenticated nunca tem delete, truncate, references nem trigger em app');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind in ('r', 'p')
     and not exists (
       select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'user_id' and not a.attisdropped)
$$, 'toda tabela de app tem user_id');

select * from finish();
rollback;
