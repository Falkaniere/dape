-- 0002: transactions, installments, bills, debts, incomes, counterparts and receivables.
-- Same conventions as 0001. `transactions` is the facts table (a single flow for the core and for dedup).

create type app.transaction_type as enum
  ('expense', 'income', 'transfer', 'statement_payment', 'debt_payment', 'reversal');
create type app.transaction_source as enum ('manual', 'chat', 'photo', 'pdf', 'ofx', 'csv', 'open_finance');
create type app.recurrence as enum ('monthly', 'yearly', 'once');
create type app.income_type as enum ('fixed', 'one_off', 'variable');

-- Debts that grow (revolving credit, overdraft, overdue loan). The balance comes from reported_balances.
create table app.debts (
  id                           uuid primary key default gen_random_uuid(),
  user_id                      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type                         text not null check (type in ('revolving', 'overdraft', 'loan', 'financing', 'other')),
  creditor                       text not null check (length(btrim(creditor)) between 1 and 80),
  monthly_rate_ppm              integer check (monthly_rate_ppm >= 0),
  planned_payment_cents bigint check (planned_payment_cents >= 0),
  due_day               integer check (due_day between 1 and 31),
  priority                   integer not null default 0,
  paid_off_at                   date,
  created_at                    timestamptz not null default now(),
  unique (user_id, id)
);

alter table app.reported_balances
  add constraint debt_reported_balances_fk
  foreign key (user_id, debt_id) references app.debts (user_id, id);

-- Occurrences are not stored: the core generates them month by month. A payment is a transaction with bill_id + reference_month.
create table app.bills (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description       text not null check (length(btrim(description)) between 1 and 120),
  amount_cents  bigint not null check (amount_cents > 0),
  recurrence     app.recurrence not null,
  due_day  integer not null check (due_day between 1 and 31),
  due_month  integer check (due_month between 1 and 12),
  start_date          date not null,
  end_date             date,
  account_id        uuid,
  card_id       uuid,
  archived_at    timestamptz,
  created_at       timestamptz not null default now(),
  check ((recurrence = 'yearly') = (due_month is not null)),
  check (end_date is null or end_date >= start_date),
  check (num_nonnulls(account_id, card_id) <= 1),
  foreign key (user_id, account_id) references app.accounts (user_id, id),
  foreign key (user_id, card_id) references app.cards (user_id, id),
  unique (user_id, id)
);

create table app.incomes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type           app.income_type not null,
  description      text not null default '',
  amount_cents bigint check (amount_cents > 0),
  floor_cents  bigint check (floor_cents >= 0),
  day            integer check (day between 1 and 31),
  reference_month    date check (extract(day from reference_month) = 1),
  start_date         date not null,
  end_date            date,
  account_id       uuid not null,
  archived_at   timestamptz,
  created_at      timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  check (
    case type
      when 'fixed' then amount_cents is not null and day is not null and floor_cents is null and reference_month is null
      when 'one_off' then amount_cents is not null and reference_month is not null and floor_cents is null
      when 'variable' then floor_cents is not null and amount_cents is null and reference_month is null
    end
  ),
  foreign key (user_id, account_id) references app.accounts (user_id, id),
  unique (user_id, id)
);

-- Nickname only: no CPF or phone.
create table app.counterparts (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nickname   text not null check (length(btrim(nickname)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

-- document_id and proposal_id get FKs in 0003 (the tables do not exist yet).
create table app.transactions (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type                 app.transaction_type not null,
  amount_cents       bigint not null check (amount_cents > 0),
  total_amount_cents bigint not null,
  date                 date not null,
  description            text not null default '',
  category            text,
  account_id             uuid,
  card_id            uuid,
  destination_account_id     uuid,
  statement_id            uuid,
  debt_id            uuid,
  bill_id       uuid,
  reference_month          date check (extract(day from reference_month) = 1),
  income_id             uuid,
  receivable_id         uuid,
  reversed_id           uuid,
  duplicate_id      uuid,
  installments             integer not null default 1 check (installments >= 1),
  interest_ppm            integer check (interest_ppm >= 0),
  source               app.transaction_source not null default 'manual',
  external_id           text,
  document_id         uuid,
  proposal_id          uuid,
  created_at            timestamptz not null default now(),
  undone_at          timestamptz,
  check (total_amount_cents >= amount_cents),
  check (num_nonnulls(bill_id, income_id) <= 1),
  check ((bill_id is not null or income_id is not null) = (reference_month is not null)),
  constraint transactions_type_consistent check (
    case type
      when 'expense' then num_nonnulls(account_id, card_id) = 1
      when 'income' then account_id is not null
      when 'transfer' then account_id is not null and destination_account_id is not null and account_id <> destination_account_id
      when 'statement_payment' then account_id is not null and statement_id is not null
      when 'debt_payment' then account_id is not null and debt_id is not null
      when 'reversal' then reversed_id is not null
    end
  ),
  foreign key (user_id, account_id) references app.accounts (user_id, id),
  foreign key (user_id, card_id) references app.cards (user_id, id),
  foreign key (user_id, destination_account_id) references app.accounts (user_id, id),
  foreign key (user_id, statement_id) references app.statements (user_id, id),
  foreign key (user_id, debt_id) references app.debts (user_id, id),
  foreign key (user_id, bill_id) references app.bills (user_id, id),
  foreign key (user_id, income_id) references app.incomes (user_id, id),
  foreign key (user_id, reversed_id) references app.transactions (user_id, id),
  foreign key (user_id, duplicate_id) references app.transactions (user_id, id),
  unique (user_id, id)
);

create unique index source_transactions_id_external_uq
  on app.transactions (user_id, source, external_id) where external_id is not null;
create unique index bill_occurrence_transactions_uq
  on app.transactions (user_id, bill_id, reference_month)
  where bill_id is not null and undone_at is null;
create index date_transactions_idx on app.transactions (user_id, date) where undone_at is null;

create table app.receivables (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  counterpart_id     uuid not null,
  transaction_id   uuid not null,
  amount_cents  bigint check (amount_cents > 0),
  combined_date  date,
  paid_off_at      date,
  created_at       timestamptz not null default now(),
  foreign key (user_id, counterpart_id) references app.counterparts (user_id, id),
  foreign key (user_id, transaction_id) references app.transactions (user_id, id),
  unique (user_id, id)
);

alter table app.transactions
  add constraint transactions_receivable_fk
  foreign key (user_id, receivable_id) references app.receivables (user_id, id);

create table app.installments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id  uuid not null,
  number         integer not null check (number >= 1),
  total          integer not null check (total >= 1),
  amount_cents bigint not null check (amount_cents > 0),
  statement_id      uuid,
  due_at       date,
  reference_month    date not null check (extract(day from reference_month) = 1),
  created_at      timestamptz not null default now(),
  check (number <= total),
  foreign key (user_id, transaction_id) references app.transactions (user_id, id),
  foreign key (user_id, statement_id) references app.statements (user_id, id),
  unique (user_id, transaction_id, number),
  unique (user_id, id)
);

-- Sum of the installments = total amount of the transaction, checked at commit.
create function app.check_installments_sum() returns trigger
  language plpgsql set search_path = ''
as $$
declare
  v_total bigint;
  v_sum  bigint;
begin
  select total_amount_cents into v_total
    from app.transactions where user_id = new.user_id and id = new.transaction_id;
  if not found then
    return null;
  end if;
  select sum(amount_cents) into v_sum
    from app.installments where user_id = new.user_id and transaction_id = new.transaction_id;
  if v_sum <> v_total then
    raise exception 'sum of the installments (%) differs from the transaction total amount (%)', v_sum, v_total
      using errcode = '23514';
  end if;
  return null;
end
$$;

revoke all on function app.check_installments_sum() from public;

create constraint trigger sum_installments
  after insert or update on app.installments
  deferrable initially deferred
  for each row execute function app.check_installments_sum();

-- data_version: goes up on every insert/update on the facts tables (basis of the Map's ETag).
create function app.increment_data_version() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  update app.profiles set data_version = data_version + 1 where user_id = new.user_id;
  return null;
end
$$;
-- Temporary CREATE: ALTER ... OWNER requires the new owner to be able to create in the schema (see 0001).
grant create on schema app to app_privileged;
alter function app.increment_data_version() owner to app_privileged;
revoke create on schema app from app_privileged;
revoke all on function app.increment_data_version() from public;

do $$
declare
  t text;
begin
  foreach t in array array[
    'accounts', 'reported_balances', 'cards', 'statements', 'debts', 'bills', 'incomes', 'counterparts',
    'transactions', 'receivables', 'installments'
  ] loop
    execute format(
      'create trigger %I after insert or update on app.%I for each row execute function app.increment_data_version()',
      t || '_data_version', t);
  end loop;
end
$$;

-- RLS e grants -------------------------------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['debts', 'bills', 'incomes', 'counterparts', 'transactions', 'receivables', 'installments'] loop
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

-- Immutability by column grant: correcting a transaction means undoing it and creating another.
grant update (undone_at) on app.transactions to authenticated;
grant update (monthly_rate_ppm, planned_payment_cents, due_day, priority, paid_off_at) on app.debts to authenticated;
grant update (end_date, archived_at) on app.bills to authenticated;
grant update (end_date, archived_at) on app.incomes to authenticated;
grant update (nickname) on app.counterparts to authenticated;
grant update (amount_cents, combined_date, paid_off_at) on app.receivables to authenticated;
