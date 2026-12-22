-- Billing: trial on sign-up, computed access, document count and AI cap per plan.
begin;
select plan(27);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@test.dev'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@test.dev');

select results_eq(
  $$select plan::text, status::text, trial_ends_at = now() + interval '7 days' from app.subscriptions where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  $$values ('basic', 'trialing', true)$$, 'a new user starts a 7-day basic trial');

insert into app.documents (id, user_id, path, mime, bytes, sha256)
select ('d0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a/' || n, 'application/pdf', 1, lpad(to_hex(n), 64, '0')
  from generate_series(1, 70) n;

create function pg_temp.doc(n int) returns uuid language sql immutable as $$ select ('d0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
-- Sets A's subscription (as the test owner) and goes back to acting as A.
create function pg_temp.sub(p_sql text) returns void language plpgsql as $$
begin
  reset role;
  execute 'update app.subscriptions set ' || p_sql || $q$ where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$q$;
  set local role authenticated;
end $$;
create function pg_temp.access() returns text language sql as $$ select access from app.current_entitlement() $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);

select results_eq(
  $$select access, documents_used, documents_limit, ai_limit_microusd, multi_month from app.current_entitlement()$$,
  $$values ('trial', 0, 20, 1000000::bigint, false)$$, 'trial: basic limits and a US$ 1 AI cap');

select throws_ok($$update app.subscriptions set plan = 'plus'$$, '42501', null, 'nobody changes their own plan');
select throws_ok($$insert into app.document_usage (document_id, month) values ('d0000000-0000-0000-0000-000000000001', '2027-01-01')$$,
  '42501', null, 'document usage is written only by the functions');

select is(app.reserve_document(pg_temp.doc(1)), 'ok', 'a slot is reserved');
select is(app.reserve_document(pg_temp.doc(1)), 'already_read', 'the same document is not reserved twice');
select lives_ok($$select app.consume_document('d0000000-0000-0000-0000-000000000001')$$, 'a successful reading consumes the slot');
select is(app.reserve_document(pg_temp.doc(1)), 'already_read', 'a read document is not read again');
select is(app.reserve_document(pg_temp.doc(2)), 'ok', 'second slot');
select lives_ok($$select app.release_document('d0000000-0000-0000-0000-000000000002')$$, 'a failed reading releases the slot');
select is((select documents_used from app.current_entitlement()), 1, 'a released slot does not count');

select is((select count(*)::int from generate_series(3, 21) n where app.reserve_document(pg_temp.doc(n)) = 'ok'), 19, 'the trial allows 20 documents');
select is(app.reserve_document(pg_temp.doc(22)), 'limit_reached', 'the 21st is refused');

reset role;
update app.document_usage set reserved_at = now() - interval '11 minutes' where document_id = pg_temp.doc(21);
set local role authenticated;
select is(app.reserve_document(pg_temp.doc(22)), 'ok', 'a reservation stuck for more than 10 minutes stops counting');

select pg_temp.sub($$trial_ends_at = now() - interval '1 second'$$);
select results_eq($$select access, documents_limit, ai_limit_microusd from app.current_entitlement()$$,
  $$values ('read_only', 0, 0::bigint)$$, 'an expired trial is read-only');
select is(app.reserve_document(pg_temp.doc(30)), 'read_only', 'read-only reserves nothing');
select is(app.reserve_plan_ai_cost('2027-01-01', 1), false, 'read-only spends no AI');

select pg_temp.sub($$status = 'active', plan = 'plus', current_period_end = now() + interval '20 days'$$);
select results_eq($$select access, documents_limit, ai_limit_microusd, multi_month from app.current_entitlement()$$,
  $$values ('paid', 60, 3000000::bigint, true)$$, 'active plus');
select is(app.reserve_plan_ai_cost('2027-01-01', 3000000), true, 'the whole plus cap can be reserved');
select is(app.reserve_plan_ai_cost('2027-01-01', 1), false, 'and not one more');

select pg_temp.sub($$current_period_end = now() - interval '8 days'$$);
select is(pg_temp.access(), 'read_only', 'an active subscription with no news for 7 days after the period stops');
select pg_temp.sub($$cancel_at_period_end = true, current_period_end = now() - interval '1 second'$$);
select is(pg_temp.access(), 'read_only', 'a cancelled renewal ends with the period, without grace');
select pg_temp.sub($$status = 'past_due', past_due_since = now() - interval '6 days'$$);
select is(pg_temp.access(), 'grace', 'late payment keeps access for 7 days');
select pg_temp.sub($$past_due_since = now() - interval '7 days'$$);
select is(pg_temp.access(), 'read_only', 'and then stops');
select pg_temp.sub($$status = 'canceled', past_due_since = null, current_period_end = now() + interval '1 day'$$);
select is(pg_temp.access(), 'paid', 'cancelled but paid until the end of the period');
select pg_temp.sub($$past_due_since = now() - interval '9 days'$$);
select is(pg_temp.access(), 'read_only', 'cancelled for non-payment has no paid period');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}', true);
select throws_ok($$select app.reserve_document('d0000000-0000-0000-0000-000000000050')$$, '23503', null, 'B cannot reserve A''s document');

select * from finish();
rollback;
