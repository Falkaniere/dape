-- 0001: identity, accounts, cards and invoices.
-- Conventions (docs/plano.md §3): schema `app` outside the Data API; user_id on every table; money in bigint of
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
  execute format('grant app_privilegiado to %I', current_user);
exception when others then
  null;
end
$$;

-- Nothing in `app` for anon or for the public; authenticated only gets what is granted table by table.
revoke all on schema app from public, anon;
grant usage on schema app to authenticated, service_role, app_privileged;
alter default privileges in schema app revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema app revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges in schema app revoke execute on functions from public, anon, authenticated, service_role;

-- Hosted Supabase: `postgres` is not a superuser and has no grant option on `auth`, so the two GRANTs below
-- become just a warning there (they work on the local test Postgres). app_privileged inherits USAGE on `auth` from `anon`,
-- the least-privileged role that already has it; without it, auth.uid() fails inside the definer functions.
grant usage on schema auth to app_privileged;
grant execute on function auth.uid() to app_privileged;
grant anon to app_privileged with inherit true, set false;

-- ALTER FUNCTION ... OWNER requires the new owner to have CREATE on the schema (the superuser skips this check; the
-- hosted `postgres` does not). The CREATE only holds during the migration: it is revoked at the end of the file.
grant create on schema app to app_privileged;

-- Enums ----------------------------------------------------------------------------------------------------------
create type app.type_account as enum ('checking', 'savings', 'money', 'reserve', 'investment');
create type app.strategy_surplus as enum ('avalanche', 'manual_order');

-- Identity and preferences ---------------------------------------------------------------------------------------
create table app.users (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  name_display text,
  version_data  bigint not null default 0,
  created_at     timestamptz not null default now()
);

create table app.preferences (
  user_id                   uuid primary key references auth.users (id) on delete cascade,
  strategy_surplus          app.strategy_surplus not null default 'avalanche',
  spending_daily_cents     bigint not null default 0 check (spending_daily_cents >= 0),
  date_target                 date,
  limit_ai_monthly_microusd bigint not null default 2000000 check (limit_ai_monthly_microusd >= 0)
);

create table app.consents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  version_terms text not null check (length(btrim(version_terms)) > 0),
  accepted_at    timestamptz not null default now(),
  revoked_at  timestamptz
);
create index consents_user_idx on app.consents (user_id, accepted_at desc);

-- Dinheiro ---------------------------------------------------------------------------------------------------------
create table app.accounts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (length(btrim(name)) between 1 and 80),
  type             app.type_account not null,
  enters_in_cash   boolean not null default true,
  enters_in_position boolean not null default true,
  archived_at     timestamptz,
  created_at        timestamptz not null default now(),
  unique (user_id, id)
);

-- Anchor: balance = latest anchor + later entries. It can be negative (overdraft) or zero.
-- The FK from debt_id to app.debts is created in migration 0002 (the table does not exist yet).
create table app.balances_provided (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id       uuid,
  debt_id      uuid,
  date           date not null,
  value_cents bigint not null,
  source         text not null default 'manual',
  created_at      timestamptz not null default now(),
  check (num_nonnulls(account_id, debt_id) = 1),
  foreign key (user_id, account_id) references app.accounts (user_id, id),
  unique (user_id, id)
);
create index balances_provided_account_idx on app.balances_provided (user_id, account_id, date);
create index balances_provided_debt_idx on app.balances_provided (user_id, debt_id, date);

create table app.cards (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name               text not null check (length(btrim(name)) between 1 and 80),
  day_closing     integer not null check (day_closing between 1 and 31),
  day_due_date     integer not null check (day_due_date between 1 and 31),
  account_payment_id uuid not null,
  archived_at       timestamptz,
  created_at          timestamptz not null default now(),
  foreign key (user_id, account_payment_id) references app.accounts (user_id, id),
  unique (user_id, id)
);

create table app.invoices (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id               uuid not null,
  period             date not null check (extract(day from period) = 1),
  closes_at                date not null,
  due_at                date not null,
  total_provided_cents bigint check (total_provided_cents >= 0),
  created_at               timestamptz not null default now(),
  foreign key (user_id, card_id) references app.cards (user_id, id),
  unique (user_id, card_id, period),
  unique (user_id, id)
);

-- RLS: enabled and forced; policies with (select auth.uid()), evaluated once per statement.
do $$
declare
  t text;
begin
  foreach t in array array[
    'users', 'preferences', 'consents', 'accounts', 'balances_provided', 'cards', 'invoices'
  ] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format(
      'create policy %I on app.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_select', t);
  end loop;

  foreach t in array array['consents', 'accounts', 'balances_provided', 'cards', 'invoices'] loop
    -- consents: authenticated only reads; writing is through a definer function (0003). The insert policy
    -- exists for the tables where the user inserts directly.
    if t <> 'consents' then
      execute format(
        'create policy %I on app.%I for insert to authenticated with check (user_id = (select auth.uid()))',
        t || '_insert', t);
    end if;
  end loop;

  foreach t in array array['accounts', 'cards', 'invoices'] loop
    execute format(
      'create policy %I on app.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update', t);
  end loop;
end
$$;

create policy users_update on app.users for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy preferences_update on app.preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Definer functions (create user, lock user, data version and AI) write as app_privileged.
create policy users_privileged on app.users for all to app_privileged using (true) with check (true);
create policy preferences_privileged on app.preferences for all to app_privileged using (true) with check (true);
create policy consents_privileged on app.consents for all to app_privileged using (true) with check (true);

-- Minimal grants. Immutability through column grants: no update of values, only of the editable fields.
grant select on app.users, app.preferences, app.consents, app.accounts, app.balances_provided,
  app.cards, app.invoices to authenticated;
grant insert on app.accounts, app.balances_provided, app.cards, app.invoices to authenticated;
grant update (name_display) on app.users to authenticated;
grant update (strategy_surplus, spending_daily_cents, date_target) on app.preferences to authenticated;
grant update (name, archived_at) on app.accounts to authenticated;
grant update (name, day_closing, day_due_date, archived_at) on app.cards to authenticated;
grant update (closes_at, due_at, total_provided_cents) on app.invoices to authenticated;

grant select, insert, update on app.users, app.preferences, app.consents to app_privileged;

-- Trigger: every new Auth user gets a row in users and preferences.
create function app.create_user() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  insert into app.users (user_id) values (new.id) on conflict do nothing;
  insert into app.preferences (user_id) values (new.id) on conflict do nothing;
  return new;
end
$$;
alter function app.create_user() owner to app_privileged;
revoke all on function app.create_user() from public;

create trigger create_user_after_insert_in_auth_users
  after insert on auth.users
  for each row execute function app.create_user();

-- Per-user lock: every write transaction starts here, serializing the same user's writes.
create function app.lock_user() returns void
  language sql security definer set search_path = ''
as $$
  select 1 from app.users where user_id = auth.uid() for update
$$;
alter function app.lock_user() owner to app_privileged;
revoke all on function app.lock_user() from public;
grant execute on function app.lock_user() to authenticated;

revoke create on schema app from app_privileged;
