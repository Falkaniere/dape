-- 0006: what the document says and the recorded lines do not explain, kept until the user solves it.
-- Additive: no existing row is rewritten.
alter type app.transaction_source add value if not exists 'spreadsheet';

alter table app.batches drop constraint batches_source_check;
alter table app.batches add constraint batches_source_check check (source in ('photo', 'pdf', 'spreadsheet'));

-- What the reading said about the whole document, so a review can be resumed. null: the document has no total.
alter table app.batches
  add column document_total_cents bigint,
  -- Balance of the previous statement minus its payments, when both are printed.
  add column carried_cents        bigint not null default 0,
  add column warnings             text[] not null default '{}';

create table app.discrepancies (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  batch_id        uuid not null,
  -- null: the document was not a card statement.
  card_id         uuid,
  reference_month date check (reference_month = date_trunc('month', reference_month)::date),
  -- Document total minus what was recorded: positive when something is missing in the app.
  amount_cents    bigint not null check (amount_cents <> 0),
  status          text not null default 'pending' check (status in ('pending', 'resolved')),
  created_at      timestamptz not null default now(),
  foreign key (user_id, batch_id) references app.batches (user_id, id),
  foreign key (user_id, card_id) references app.cards (user_id, id),
  unique (user_id, batch_id),
  unique (user_id, id)
);

alter table app.discrepancies enable row level security;
alter table app.discrepancies force row level security;
create policy discrepancies_select on app.discrepancies for select to authenticated using (user_id = (select auth.uid()));
create policy discrepancies_insert on app.discrepancies for insert to authenticated with check (user_id = (select auth.uid()));
create policy discrepancies_update on app.discrepancies for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The amount never changes: a discrepancy is solved, not adjusted.
grant select, insert on app.discrepancies to authenticated;
grant update (status) on app.discrepancies to authenticated;
