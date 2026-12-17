-- Fumaça do ambiente de teste: pgTAP instalado e shim do auth.uid() funcionando.
begin;
select plan(2);

select has_extension('pgtap', 'a extensão pgtap existe');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(
  auth.uid(),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'auth.uid() devolve o sub configurado via set_config'
);

select * from finish();
rollback;
