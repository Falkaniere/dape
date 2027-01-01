-- 0010: sign-up by invitation, with a waitlist.
-- Additive. Nothing changes until `invite_only` is turned on:
--   update app.signup_settings set invite_only = true;
grant create on schema app to app_privileged;

-- One row. The same switch closes the sign-up (trigger below) and shows the "em breve" screen.
create table app.signup_settings (
  single      boolean primary key default true check (single),
  invite_only boolean not null default false
);
insert into app.signup_settings default values;

-- Who is waiting and who was invited. These people have no account yet, so there is no user_id. The row leaves when the account is created.
create table app.waitlist (
  email      text primary key check (email = lower(btrim(email)) and length(email) between 6 and 254),
  created_at timestamptz not null default now(),
  invited_at timestamptz
);

-- Who may invite. Rows are only written by hand in the database.
create table app.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

do $$
declare
  t text;
begin
  foreach t in array array['signup_settings', 'waitlist', 'admins'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for select to app_privileged using (true)', 'privileged_' || t || '_select', t);
  end loop;
end
$$;
create policy privileged_waitlist_insert on app.waitlist for insert to app_privileged with check (true);
create policy privileged_waitlist_update on app.waitlist for update to app_privileged using (true) with check (true);
create policy privileged_waitlist_delete on app.waitlist for delete to app_privileged using (true);
create policy admins_select on app.admins for select to authenticated using (user_id = (select auth.uid()));

grant select on app.signup_settings, app.admins to app_privileged;
grant select, insert, update, delete on app.waitlist to app_privileged;
grant select on app.admins to authenticated;

create function app.is_invite_only() returns boolean
  language sql stable security definer set search_path = ''
as $$
  select invite_only from app.signup_settings
$$;

-- Same answer whether the e-mail was already there or not.
create function app.join_waitlist(p_email text) returns void
  language sql security definer set search_path = ''
as $$
  insert into app.waitlist (email) values (lower(btrim(p_email))) on conflict (email) do nothing
$$;

create function app.require_admin() returns void
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from app.admins where user_id = auth.uid()) then
    raise exception 'admin only' using errcode = '42501';
  end if;
end
$$;

create function app.list_waitlist() returns table (email text, created_at timestamptz, invited_at timestamptz)
  language plpgsql stable security definer set search_path = ''
as $$
begin
  perform app.require_admin();
  return query select w.email, w.created_at, w.invited_at from app.waitlist w order by w.created_at, w.email;
end
$$;

-- Also for someone who is not on the list. Inviting again keeps the first date.
create function app.invite(p_email text) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_admin();
  insert into app.waitlist as w (email, invited_at) values (lower(btrim(p_email)), now())
    on conflict (email) do update set invited_at = coalesce(w.invited_at, excluded.invited_at);
end
$$;

-- Takes back an invitation not used yet, and serves who asks to leave the list.
create function app.remove_from_waitlist(p_email text) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  perform app.require_admin();
  delete from app.waitlist where email = lower(btrim(p_email));
end
$$;

-- The lock: Supabase Auth creates the user when the first code is requested, whatever the screen asked for.
-- Signing in again creates nothing, so who already has an account is never stopped here.
create function app.guard_signup() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if (select invite_only from app.signup_settings)
     and not exists (select 1 from app.waitlist where email = lower(btrim(new.email)) and invited_at is not null) then
    raise exception 'signup requires an invitation' using errcode = '42501';
  end if;
  return new;
end
$$;

-- After: the e-mail now belongs to an account, or to an account that was deleted. Either way it leaves the list.
create function app.leave_waitlist() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  delete from app.waitlist where email = lower(btrim(case when tg_op = 'DELETE' then old.email else new.email end));
  return null;
end
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'is_invite_only()', 'join_waitlist(text)', 'require_admin()', 'list_waitlist()', 'invite(text)',
    'remove_from_waitlist(text)', 'guard_signup()', 'leave_waitlist()'
  ] loop
    execute format('alter function app.%s owner to app_privileged', f);
    execute format('revoke all on function app.%s from public', f);
  end loop;
end
$$;
grant execute on function app.is_invite_only(), app.join_waitlist(text), app.list_waitlist(), app.invite(text),
  app.remove_from_waitlist(text) to authenticated;

create trigger guard_signup_before_insert_on_auth_users
  before insert on auth.users for each row execute function app.guard_signup();
create trigger leave_waitlist_after_change_on_auth_users
  after insert or delete on auth.users for each row execute function app.leave_waitlist();

revoke create on schema app from app_privileged;
