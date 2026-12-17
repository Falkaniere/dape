-- T24: imutabilidade por grants de coluna. Toda coluna sem grant de update dá permission denied, em toda tabela.
begin;
select no_plan();

create schema teste;
grant usage on schema teste to authenticated;
create function teste.tentar(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end $$;
grant execute on function teste.tentar(text) to authenticated;

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@teste.dev');
insert into app.contas (id, user_id, nome, tipo) values ('c1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Conta de A', 'corrente');
insert into app.lancamentos (id, user_id, tipo, valor_centavos, valor_total_centavos, data, conta_id)
values ('c5000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'despesa', 100, 100, '2027-01-02', 'c1000000-0000-0000-0000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);

select is(teste.tentar('update app.lancamentos set valor_centavos = 1'), '42501', 'lancamentos.valor_centavos é imutável (permission denied for column)');
select is(teste.tentar('update app.lancamentos set desfeito_em = now()'), 'ok', 'lancamentos.desfeito_em pode ser preenchido (desfazer)');
select is(teste.tentar('update app.contas set nome = nome'), 'ok', 'contas.nome é editável');
select is(teste.tentar('update app.contas set tipo = tipo'), '42501', 'contas.tipo é imutável');
select is(teste.tentar('update app.preferencias set limite_ia_mensal_microusd = 1'), '42501', 'o usuário não sobe o próprio limite de IA');
select is(teste.tentar('update app.preferencias set gasto_diario_centavos = 100'), 'ok', 'preferencias.gasto_diario_centavos é editável');
select is(teste.tentar('update app.usuarios set versao_dados = 0'), '42501', 'o usuário não mexe em versao_dados');

-- Toda coluna sem grant de update, em toda tabela, é negada (inclui user_id).
select is(
  teste.tentar(format('update app.%I set %I = %I', c.relname, a.attname, a.attname)), '42501',
  format('%s.%s é imutável', c.relname, a.attname))
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
where n.nspname = 'app' and c.relkind in ('r', 'p')
  and not has_column_privilege('authenticated', c.oid, a.attname, 'UPDATE')
order by c.relname, a.attnum;

select * from finish();
rollback;
