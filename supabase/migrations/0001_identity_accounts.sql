-- 0001: identity, accounts, cards and statements.
-- Conventions (docs/plan.md §3): schema `app` outside the Data API; user_id on every table; money in bigint
-- cents; composite FKs (user_id, x_id) to prevent cross-tenant references; RLS enabled and FORCED;
-- writes only through column grants; nothing is deleted in normal use (archive/undo).

create schema if not exists app;

-- Owner of the security definer functions (no login). The functions access the tables through their own policies
-- (`to app_privileged`), because Supabase's `postgres` is not a superuser and cannot grant BYPASSRLS.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_privileged') then
    create role app_privileged nologin noinherit;
  end if;
end
$$;

-- The migration executor must be able to hand ownership of the functions to the role.
do $$
begin
  execute format('grant app_privileged to %I', current_user);
exception when others then
  null;
end
$$;

-- Nothing in `app` for anon or the public; authenticated only gets what is granted table by table.
revoke all on schema app from public, anon;
grant usage on schema app to authenticated, service_role, app_privileged;
alter default privileges in schema app revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema app revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges in schema app revoke execute on functions from public, anon, authenticated, service_role;

-- Hosted Supabase: `postgres` is not a superuser and has no grant option on `auth`, so the two GRANTs below
-- only raise a warning there (they work on the local Postgres used by the tests). app_privileged inherits USAGE on `auth` from `anon`,
-- the least-privileged role that already has it; without it, auth.uid() fails inside the definer functions.
grant usage on schema auth to app_privileged;
grant execute on function auth.uid() to app_privileged;
grant anon to app_privileged with inherit true, set false;

-- ALTER FUNCTION ... OWNER requires the new owner to have CREATE on the schema (a superuser skips this check; the
-- hosted `postgres` does not). The CREATE only holds during the migration: it is revoked at the end of the file.
grant create on schema app to app_privileged;

-- Enums ----------------------------------------------------------------------------------------------------------
create type app.account_type as enum ('checking', 'savings', 'cash', 'reserve', 'investment');
create type app.surplus_strategy as enum ('avalanche', 'manual_order');

-- Identity and preferences ----------------------------------------------------------------------------------------
create table app.profiles (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  data_version  bigint not null default 0,
  created_at     timestamptz not null default now()
);

create table app.preferences (
  user_id                   uuid primary key references auth.users (id) on delete cascade,
  surplus_strategy          app.surplus_strategy not null default 'avalanche',
  daily_spending_cents     bigint not null default 0 check (daily_spending_cents >= 0),
  target_date                 date,
  monthly_ai_limit_microusd bigint not null default 2000000 check (monthly_ai_limit_microusd >= 0)
);

create table app.consents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  terms_version text not null check (length(btrim(terms_version)) > 0),
  accepted_at    timestamptz not null default now(),
  revoked_at  timestamptz
);
create index consents_user_idx on app.consents (user_id, accepted_at desc);

-- Dinheiro ---------------------------------------------------------------------------------------------------------
create table app.accounts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (length(btrim(name)) between 1 and 80),
  type             app.account_type not null,
  enters_cash   boolean not null default true,
  enters_position boolean not null default true,
  archived_at     timestamptz,
  created_at        timestamptz not null default now(),
  unique (user_id, id)
);

-- Anchor: balance = latest anchor + later transactions. May be negative (overdraft) or zero.
-- The FK from debt_id to app.debts is created in migration 0002 (the table does not exist yet).
create table app.reported_balances (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id       uuid,
  debt_id      uuid,
  date           date not null,
  amount_cents bigint not null,
  source         text not null default 'manual',
  created_at      timestamptz not null default now(),
  check (num_nonnulls(account_id, debt_id) = 1),
  foreign key (user_id, account_id) references app.accounts (user_id, id),
  unique (user_id, id)
);
create index account_reported_balances_idx on app.reported_balances (user_id, account_id, date);
create index debt_reported_balances_idx on app.reported_balances (user_id, debt_id, date);

create table app.cards (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name               text not null check (length(btrim(name)) between 1 and 80),
  closing_day     integer not null check (closing_day between 1 and 31),
  due_day     integer not null check (due_day between 1 and 31),
  payment_account_id uuid not null,
  archived_at       timestamptz,
  created_at          timestamptz not null default now(),
  foreign key (user_id, payment_account_id) references app.accounts (user_id, id),
  unique (user_id, id)
);

create table app.statements (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id               uuid not null,
  reference_month             date not null check (extract(day from reference_month) = 1),
  closes_at                date not null,
  due_at                date not null,
  reported_total_cents bigint check (reported_total_cents >= 0),
  created_at               timestamptz not null default now(),
  foreign key (user_id, card_id) references app.cards (user_id, id),
  unique (user_id, card_id, reference_month),
  unique (user_id, id)
);

-- RLS: enabled and forced; policies with (select auth.uid()), evaluated once per statement.
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'preferences', 'consents', 'accounts', 'reported_balances', 'cards', 'statements'
  ] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format(
      'create policy %I on app.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_select', t);
  end loop;

  foreach t in array array['consents', 'accounts', 'reported_balances', 'cards', 'statements'] loop
    -- consents: authenticated only reads; writes go through a definer function (0003). The insert policy
    -- exists for the tables where the user inserts directly.
    if t <> 'consents' then
      execute format(
        'create policy %I on app.%I for insert to authenticated with check (user_id = (select auth.uid()))',
        t || '_insert', t);
    end if;
  end loop;

  foreach t in array array['accounts', 'cards', 'statements'] loop
    execute format(
      'create policy %I on app.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update', t);
  end loop;
end
$$;

create policy profiles_update on app.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy preferences_update on app.preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Definer functions (create profile, lock user, data version and AI) write as app_privileged.
create policy privileged_profiles on app.profiles for all to app_privileged using (true) with check (true);
create policy privileged_preferences on app.preferences for all to app_privileged using (true) with check (true);
create policy privileged_consents on app.consents for all to app_privileged using (true) with check (true);

-- Minimal grants. Immutability through column grants: no update of amounts, only of the editable fields.
grant select on app.profiles, app.preferences, app.consents, app.accounts, app.reported_balances,
  app.cards, app.statements to authenticated;
grant insert on app.accounts, app.reported_balances, app.cards, app.statements to authenticated;
grant update (display_name) on app.profiles to authenticated;
grant update (surplus_strategy, daily_spending_cents, target_date) on app.preferences to authenticated;
grant update (name, archived_at) on app.accounts to authenticated;
grant update (name, closing_day, due_day, archived_at) on app.cards to authenticated;
grant update (closes_at, due_at, reported_total_cents) on app.statements to authenticated;

grant select, insert, update on app.profiles, app.preferences, app.consents to app_privileged;

-- Trigger: every new Auth user gets a row in profiles and preferences.
create function app.create_profile() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  insert into app.profiles (user_id) values (new.id) on conflict do nothing;
  insert into app.preferences (user_id) values (new.id) on conflict do nothing;
  return new;
end
$$;
alter function app.create_profile() owner to app_privileged;
revoke all on function app.create_profile() from public;

create trigger create_profile_after_insert_on_auth_users
  after insert on auth.users
  for each row execute function app.create_profile();

-- Per-user lock: every write transaction starts here, serializing writes of the same user.
create function app.lock_user() returns void
  language sql security definer set search_path = ''
as $$
  select 1 from app.profiles where user_id = auth.uid() for update
$$;
alter function app.lock_user() owner to app_privileged;
revoke all on function app.lock_user() from public;
grant execute on function app.lock_user() to authenticated;

revoke create on schema app from app_privileged;
