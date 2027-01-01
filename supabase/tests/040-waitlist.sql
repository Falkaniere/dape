-- Sign-up by invitation and the waitlist (0010).
begin;
select plan(18);

select lives_ok($$insert into auth.users (id, email) values ('aaaaaaaa-0000-4000-8000-000000000001', 'admin@test.dev')$$,
  'with the switch off anyone signs up');
insert into auth.users (id, email) values ('aaaaaaaa-0000-4000-8000-000000000002', 'old@test.dev');
insert into app.admins values ('aaaaaaaa-0000-4000-8000-000000000001');
update app.signup_settings set invite_only = true;

select throws_ok($$insert into auth.users (id, email) values (gen_random_uuid(), 'new@test.dev')$$,
  '42501', 'signup requires an invitation', 'closed: who was not invited gets no account');
select throws_ok($$insert into auth.users (id, email) values (gen_random_uuid(), null)$$,
  '42501', null, 'closed: nor does a user without e-mail');
select lives_ok($$update auth.users set email = email where email = 'old@test.dev'$$, 'who already has an account goes on');

set local role authenticated;
select set_config('request.jwt.claims', '', true);
select is(app.is_invite_only(), true, 'a visitor can read the switch');
select lives_ok($$select app.join_waitlist('  New@Test.dev ')$$, 'a visitor joins the list');
select lives_ok($$select app.join_waitlist('new@test.dev')$$, 'joining twice says nothing different');
select throws_ok($$select * from app.list_waitlist()$$, '42501', null, 'a visitor does not read the list');
select throws_ok($$select * from app.waitlist$$, '42501', null, 'nor the table');
select throws_ok($$select app.invite('new@test.dev')$$, '42501', 'admin only', 'nor invites');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000002"}', true);
select throws_ok($$select app.invite('new@test.dev')$$, '42501', 'admin only', 'an ordinary user does not invite');
select throws_ok($$select app.remove_from_waitlist('new@test.dev')$$, '42501', 'admin only', 'nor removes');
select is_empty($$select * from app.admins$$, 'nor sees who the admins are');

reset role;
select throws_ok($$insert into auth.users (id, email) values (gen_random_uuid(), 'new@test.dev')$$,
  '42501', null, 'being on the list is not an invitation');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001"}', true);
select app.invite('NEW@test.dev');
select results_eq($$select email, invited_at is not null from app.list_waitlist()$$, $$values ('new@test.dev', true)$$,
  'the admin invites and sees one row, in lower case');

reset role;
select lives_ok($$insert into auth.users (id, email) values ('aaaaaaaa-0000-4000-8000-000000000003', 'new@test.dev')$$,
  'the invited person signs up');
select is_empty($$select 1 from app.waitlist$$, 'and leaves the list');

insert into app.waitlist (email) values ('new@test.dev');
delete from auth.users where email = 'new@test.dev';
select is_empty($$select 1 from app.waitlist$$, 'deleting the account leaves no e-mail behind');

select * from finish();
rollback;
