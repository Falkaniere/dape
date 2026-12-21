-- 0002: entries, installments, commitments, debts, incomes, counterparties and receivables.
-- Same conventions as 0001. `entries` is the facts table (a single flow for the core and for dedup).

create type app.type_entry as enum
  ('expense', 'revenue', 'transfer', 'payment_invoice', 'payment_debt', 'reversal');
create type app.source_entry as enum ('manual', 'chat', 'photo', 'pdf', 'ofx', 'csv', 'open_finance');
create type app.recurrence as enum ('monthly', 'yearly', 'unique');
create type app.type_income as enum ('fixed', 'oneOff', 'variable');

-- Debts that grow (revolving credit, overdraft, late loan). The balance comes from balances_provided.
create table app.debts (
  id                           uuid primary key default gen_random_uuid(),
  user_id                      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type                         text not null check (type in ('revolving', 'overdraft', 'loan', 'financing', 'other')),
  creditor                       text not null check (length(btrim(creditor)) between 1 and 80),
  rate_monthly_ppm              integer check (rate_monthly_ppm >= 0),
  payment_planned_cents bigint check (payment_planned_cents >= 0),
  day_due_date               integer check (day_due_date between 1 and 31),
  priority                   integer not null default 0,
  settled_at                   date,
  created_at                    timestamptz not null default now(),
  unique (user_id, id)
);

alter table app.balances_provided
  add constraint balances_provided_debt_fk
  foreign key (user_id, debt_id) references app.debts (user_id, id);

-- Occurrences are not saved: the core generates them month by month. The payment is an entry with commitment_id + period.
create table app.commitments (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description       text not null check (length(btrim(description)) between 1 and 120),
  value_cents  bigint not null check (value_cents > 0),
  recurrence     app.recurrence not null,
  day_due_date  integer not null check (day_due_date between 1 and 31),
  month_due_date  integer check (month_due_date between 1 and 12),
  start_date          date not null,
  end_date             date,
  account_id        uuid,
  card_id       uuid,
  archived_at    timestamptz,
  created_at       timestamptz not null default now(),
  check ((recurrence = 'yearly') = (month_due_date is not null)),
  check (end_date is null or end_date >= start_date),
  check (num_nonnulls(account_id, card_id) <= 1),
  foreign key (user_id, account_id) references app.accounts (user_id, id),
  foreign key (user_id, card_id) references app.cards (user_id, id),
  unique (user_id, id)
);

create table app.incomes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type           app.type_income not null,
  description      text not null default '',
  value_cents bigint check (value_cents > 0),
  floor_cents  bigint check (floor_cents >= 0),
  day            integer check (day between 1 and 31),
  period    date check (extract(day from period) = 1),
  start_date         date not null,
  end_date            date,
  account_id       uuid not null,
  archived_at   timestamptz,
  created_at      timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  check (
    case type
      when 'fixed' then value_cents is not null and day is not null and floor_cents is null and period is null
      when 'oneOff' then value_cents is not null and period is not null and floor_cents is null
      when 'variable' then floor_cents is not null and value_cents is null and period is null
    end
  ),
  foreign key (user_id, account_id) references app.accounts (user_id, id),
  unique (user_id, id)
);

-- Nickname only: no CPF or phone.
create table app.counterparties (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nickname   text not null check (length(btrim(nickname)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

-- document_id and proposal_id get an FK in 0003 (the tables do not exist yet).
create table app.entries (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type                 app.type_entry not null,
  value_cents       bigint not null check (value_cents > 0),
  value_total_cents bigint not null,
  date                 date not null,
  description            text not null default '',
  category            text,
  account_id             uuid,
  card_id            uuid,
  account_destination_id     uuid,
  invoice_id            uuid,
  debt_id            uuid,
  commitment_id       uuid,
  period          date check (extract(day from period) = 1),
  income_id             uuid,
  receivable_id         uuid,
  reverses_id           uuid,
  id_duplicate      uuid,
  installments             integer not null default 1 check (installments >= 1),
  interest_ppm            integer check (interest_ppm >= 0),
  source               app.source_entry not null default 'manual',
  id_external           text,
  document_id         uuid,
  proposal_id          uuid,
  created_at            timestamptz not null default now(),
  undone_at          timestamptz,
  check (value_total_cents >= value_cents),
  check (num_nonnulls(commitment_id, income_id) <= 1),
  check ((commitment_id is not null or income_id is not null) = (period is not null)),
  constraint entries_type_consistent check (
    case type
      when 'expense' then num_nonnulls(account_id, card_id) = 1
      when 'revenue' then account_id is not null
      when 'transfer' then account_id is not null and account_destination_id is not null and account_id <> account_destination_id
      when 'payment_invoice' then account_id is not null and invoice_id is not null
      when 'payment_debt' then account_id is not null and debt_id is not null
      when 'reversal' then reverses_id is not null
    end
  ),
  foreign key (user_id, account_id) references app.accounts (user_id, id),
  foreign key (user_id, card_id) references app.cards (user_id, id),
  foreign key (user_id, account_destination_id) references app.accounts (user_id, id),
  foreign key (user_id, invoice_id) references app.invoices (user_id, id),
  foreign key (user_id, debt_id) references app.debts (user_id, id),
  foreign key (user_id, commitment_id) references app.commitments (user_id, id),
  foreign key (user_id, income_id) references app.incomes (user_id, id),
  foreign key (user_id, reverses_id) references app.entries (user_id, id),
  foreign key (user_id, id_duplicate) references app.entries (user_id, id),
  unique (user_id, id)
);

create unique index entries_source_id_external_uq
  on app.entries (user_id, source, id_external) where id_external is not null;
create unique index entries_occurrence_commitment_uq
  on app.entries (user_id, commitment_id, period)
  where commitment_id is not null and undone_at is null;
create index entries_date_idx on app.entries (user_id, date) where undone_at is null;

create table app.receivable (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  counterparty_id     uuid not null,
  entry_id   uuid not null,
  value_cents  bigint check (value_cents > 0),
  date_combined  date,
  settled_at      date,
  created_at       timestamptz not null default now(),
  foreign key (user_id, counterparty_id) references app.counterparties (user_id, id),
  foreign key (user_id, entry_id) references app.entries (user_id, id),
  unique (user_id, id)
);

alter table app.entries
  add constraint entries_receivable_fk
  foreign key (user_id, receivable_id) references app.receivable (user_id, id);

create table app.installments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_id  uuid not null,
  number         integer not null check (number >= 1),
  total          integer not null check (total >= 1),
  value_cents bigint not null check (value_cents > 0),
  invoice_id      uuid,
  due_at       date,
  period    date not null check (extract(day from period) = 1),
  created_at      timestamptz not null default now(),
  check (number <= total),
  foreign key (user_id, entry_id) references app.entries (user_id, id),
  foreign key (user_id, invoice_id) references app.invoices (user_id, id),
  unique (user_id, entry_id, number),
  unique (user_id, id)
);

-- Sum of installments = the entry's total value, checked at commit.
create function app.checar_sum_installments() returns trigger
  language plpgsql set search_path = ''
as $$
declare
  v_total bigint;
  v_sum  bigint;
begin
  select value_total_cents into v_total
    from app.entries where user_id = new.user_id and id = new.entry_id;
  if not found then
    return null;
  end if;
  select sum(value_cents) into v_sum
    from app.installments where user_id = new.user_id and entry_id = new.entry_id;
  if v_sum <> v_total then
    raise exception 'the sum of the installments (%) differs from the entry total value (%)', v_sum, v_total
      using errcode = '23514';
  end if;
  return null;
end
$$;

revoke all on function app.checar_sum_installments() from public;

create constraint trigger installments_sum
  after insert or update on app.installments
  deferrable initially deferred
  for each row execute function app.checar_sum_installments();

-- version_data: goes up on every insert/update on the facts tables (basis of the Map's ETag).
create function app.increment_version_data() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  update app.users set version_data = version_data + 1 where user_id = new.user_id;
  return null;
end
$$;
-- Temporary CREATE: ALTER ... OWNER requires the new owner to be able to create in the schema (see 0001).
grant create on schema app to app_privileged;
alter function app.increment_version_data() owner to app_privileged;
revoke create on schema app from app_privileged;
revoke all on function app.increment_version_data() from public;

do $$
declare
  t text;
begin
  foreach t in array array[
    'accounts', 'balances_provided', 'cards', 'invoices', 'debts', 'commitments', 'incomes', 'counterparties',
    'entries', 'receivable', 'installments'
  ] loop
    execute format(
      'create trigger %I after insert or update on app.%I for each row execute function app.increment_version_data()',
      t || '_version_data', t);
  end loop;
end
$$;

-- RLS e grants -------------------------------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['debts', 'commitments', 'incomes', 'counterparties', 'entries', 'receivable', 'installments'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select', t);
    execute format('create policy %I on app.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert', t);
    execute format('grant select, insert on app.%I to authenticated', t);
    if t <> 'installments' then
      execute format(
        'create policy %I on app.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
        t || '_update', t);
    end if;
  end loop;
end
$$;

-- Immutability by column grant: fixing an entry is undoing it and creating another.
grant update (undone_at) on app.entries to authenticated;
grant update (rate_monthly_ppm, payment_planned_cents, day_due_date, priority, settled_at) on app.debts to authenticated;
grant update (end_date, archived_at) on app.commitments to authenticated;
grant update (end_date, archived_at) on app.incomes to authenticated;
grant update (nickname) on app.counterparties to authenticated;
grant update (value_cents, date_combined, settled_at) on app.receivable to authenticated;
