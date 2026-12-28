-- 0005: ceiling the user chooses for each spending category, and permission to change ONLY the category of a transaction.
-- (0004 belongs to the paid plans, still in review.) Additive: nothing that exists is rewritten.
create table app.category_ceilings (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category     text not null check (category = btrim(category) and length(category) between 1 and 40),
  -- null: the category exists (the user created it, or removed its ceiling) and has no ceiling.
  amount_cents bigint check (amount_cents > 0),
  created_at   timestamptz not null default now(),
  unique (user_id, category),
  unique (user_id, id)
);

alter table app.category_ceilings enable row level security;
alter table app.category_ceilings force row level security;
create policy category_ceilings_select on app.category_ceilings for select to authenticated using (user_id = (select auth.uid()));
create policy category_ceilings_insert on app.category_ceilings for insert to authenticated with check (user_id = (select auth.uid()));
create policy category_ceilings_update on app.category_ceilings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Column grants: no delete, and the category of a ceiling never changes.
grant select, insert on app.category_ceilings to authenticated;
grant update (amount_cents) on app.category_ceilings to authenticated;

-- The category says what a purchase was, not how much or when: amount and date stay immutable.
grant update (category) on app.transactions to authenticated;
