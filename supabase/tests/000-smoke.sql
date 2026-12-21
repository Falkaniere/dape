-- Environment smoke test: pgTAP installed and the auth.uid() shim working.
begin;
select plan(2);

select has_extension('pgtap', 'the pgtap extension exists');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select is(
  auth.uid(),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'auth.uid() devolve o sub configurado via set_config'
);

select * from finish();
rollback;
