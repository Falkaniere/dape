-- 0009: a bill can change its amount and due day from a month on, and its name.
-- Additive: no existing row is rewritten. The amount and the day a bill was registered with stay as they are.
create table app.bill_changes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bill_id      uuid not null,
  -- First month with the new amount and day.
  from_month   date not null check (from_month = date_trunc('month', from_month)::date),
  amount_cents bigint not null check (amount_cents > 0),
  due_day      integer not null check (due_day between 1 and 31),
  -- The change recorded last wins in every month from its own on, so the order must be the one of writing.
  created_at   timestamptz not null default clock_timestamp(),
  foreign key (user_id, bill_id) references app.bills (user_id, id),
  unique (user_id, id)
);
create index bill_changes_bill_idx on app.bill_changes (user_id, bill_id);

create trigger bill_changes_data_version after insert or update on app.bill_changes
  for each row execute function app.increment_data_version();

alter table app.bill_changes enable row level security;
alter table app.bill_changes force row level security;
create policy bill_changes_select on app.bill_changes for select to authenticated using (user_id = (select auth.uid()));
create policy bill_changes_insert on app.bill_changes for insert to authenticated with check (user_id = (select auth.uid()));

-- No update and no delete: a new change replaces the earlier ones from its month on.
grant select, insert on app.bill_changes to authenticated;

-- The name says what the bill is, not how much or when.
grant update (description) on app.bills to authenticated;
