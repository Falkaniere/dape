-- 0004: billing. Subscription per user, document count per month and the access rules.
-- Access ("trial", "paid", "grace", "read_only") is computed from the dates, never stored, so a routine or a webhook
-- that fails to run cannot leave anyone unlocked. authenticated only reads; the server writes subscriptions as
-- service_role (provider webhook) and document usage through the definer functions below.

create type app.plan as enum ('basic', 'plus');
create type app.subscription_status as enum ('trialing', 'active', 'past_due', 'canceled');

create table app.subscriptions (
  user_id                uuid primary key references auth.users (id) on delete cascade,
  plan                   app.plan not null default 'basic',
  status                 app.subscription_status not null default 'trialing',
  trial_ends_at          timestamptz not null default (now() + interval '7 days'),
  current_period_end     timestamptz,
  past_due_since         timestamptz,
  cancel_at_period_end   boolean not null default false,
  stripe_customer_id     text unique,
  stripe_subscription_id text unique,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

-- One row per document the AI is reading ('reserved') or has read ('consumed').
create table app.document_usage (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document_id uuid not null,
  month       date not null check (extract(day from month) = 1),
  status      text not null default 'reserved' check (status in ('reserved', 'consumed')),
  reserved_at timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  primary key (user_id, document_id),
  foreign key (user_id, document_id) references app.documents (user_id, id) on delete cascade
);
create index document_usage_month_idx on app.document_usage (user_id, month);

-- Provider events already applied (idempotency): ids and types only, no amounts or personal data.
create table app.billing_events (
  id         text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  type       text not null,
  created_at timestamptz not null default now()
);

-- RLS e grants ----------------------------------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['subscriptions', 'document_usage', 'billing_events'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select', t);
    execute format('grant select on app.%I to authenticated', t);
    execute format('create policy %I on app.%I for all to app_privileged using (true) with check (true)', t || '_privileged', t);
  end loop;
end
$$;

grant select, insert, update, delete on app.subscriptions, app.document_usage to app_privileged;
grant select, insert, update on app.subscriptions to service_role;
grant select, insert on app.billing_events to service_role;

-- Functions -------------------------------------------------------------------------------------------------------
grant create on schema app to app_privileged;

-- Every new user starts the 7-day trial.
create function app.create_subscription() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  insert into app.subscriptions (user_id) values (new.id) on conflict do nothing;
  return new;
end
$$;

create trigger create_subscription_after_insert_on_auth_users
  after insert on auth.users
  for each row execute function app.create_subscription();

-- Accounts that already exist. The launch guide restarts their trial on the day billing is turned on.
insert into app.subscriptions (user_id) select id from auth.users on conflict do nothing;

-- The single source of what the current user may do. Screens and server checks both read it.
create function app.current_entitlement()
  returns table (
    access text, plan app.plan, status app.subscription_status, trial_ends_at timestamptz, current_period_end timestamptz,
    past_due_since timestamptz, cancel_at_period_end boolean, documents_used integer, documents_limit integer,
    ai_limit_microusd bigint, multi_month boolean
  )
  language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user  uuid := auth.uid();
  v_month date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  s       app.subscriptions;
  v_access text;
  v_used   integer;
begin
  if v_user is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  select * into s from app.subscriptions where user_id = v_user;

  v_access := case
    when s.user_id is null then 'read_only'
    when s.status = 'trialing' and now() < s.trial_ends_at then 'trial'
    -- 7 extra days: a Pix renewal can take that long to be confirmed.
    when s.status = 'active' and s.cancel_at_period_end and now() >= s.current_period_end then 'read_only'
    when s.status = 'active' and (s.current_period_end is null or now() < s.current_period_end + interval '7 days') then 'paid'
    when s.status = 'past_due' and now() < s.past_due_since + interval '7 days' then 'grace'
    when s.status = 'canceled' and s.past_due_since is null and now() < s.current_period_end then 'paid'
    when s.status = 'canceled' and s.past_due_since is null and now() < s.trial_ends_at then 'trial'
    else 'read_only'
  end;

  -- The trial counts everything since it began; a plan counts the calendar month in São Paulo.
  select count(*)::integer into v_used
    from app.document_usage u
   where u.user_id = v_user
     and (u.status = 'consumed' or u.reserved_at > now() - interval '10 minutes')
     and case when v_access = 'trial' then u.created_at >= s.trial_ends_at - interval '7 days' else u.month = v_month end;

  return query select
    v_access, s.plan, s.status, s.trial_ends_at, s.current_period_end, s.past_due_since,
    coalesce(s.cancel_at_period_end, false), v_used,
    case when v_access = 'read_only' then 0 when v_access = 'trial' or s.plan = 'basic' then 20 else 60 end,
    (case when v_access = 'read_only' then 0 when v_access = 'trial' then 1000000 when s.plan = 'basic' then 1500000 else 3000000 end)::bigint,
    v_access in ('paid', 'grace') and s.plan = 'plus';
end
$$;

-- Atomic slot for one AI reading: 'ok', 'read_only', 'limit_reached' or 'already_read'.
create function app.reserve_document(p_document uuid) returns text
  language plpgsql security definer set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_month  date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  e        record;
begin
  if v_user is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  -- Serializes the reservations of one user, so two at once cannot pass the limit.
  perform 1 from app.subscriptions where user_id = v_user for update;
  select * into e from app.current_entitlement();
  if e.access = 'read_only' then
    return 'read_only';
  end if;
  if exists (select 1 from app.document_usage
              where user_id = v_user and document_id = p_document
                and (status = 'consumed' or reserved_at > now() - interval '10 minutes')) then
    return 'already_read';
  end if;
  if e.documents_used >= e.documents_limit then
    return 'limit_reached';
  end if;
  insert into app.document_usage (user_id, document_id, month) values (v_user, p_document, v_month)
  on conflict (user_id, document_id) do update set month = excluded.month, reserved_at = now(), created_at = now();
  return 'ok';
end
$$;

create function app.consume_document(p_document uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  update app.document_usage set status = 'consumed' where user_id = auth.uid() and document_id = p_document;
end
$$;

create function app.release_document(p_document uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  delete from app.document_usage where user_id = auth.uid() and document_id = p_document and status = 'reserved';
end
$$;

-- Same reservation as app.reserve_ai_cost, but against the plan's cap. The server calls it when billing is on;
-- settlement stays in app.settle_ai_cost. The trial cap covers the whole trial, even across two months.
create function app.reserve_plan_ai_cost(p_month date, p_cost_max bigint) returns boolean
  language plpgsql security definer set search_path = ''
as $$
declare
  v_user  uuid := auth.uid();
  v_month date := date_trunc('month', p_month)::date;
  v_from  date;
  e       record;
begin
  if v_user is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  if p_cost_max is null or p_cost_max < 0 then
    raise exception 'invalid maximum cost' using errcode = '22023';
  end if;
  perform 1 from app.subscriptions where user_id = v_user for update;
  select * into e from app.current_entitlement();
  if e.access = 'read_only' then
    return false;
  end if;
  v_from := case when e.access = 'trial'
    then date_trunc('month', (e.trial_ends_at - interval '7 days') at time zone 'America/Sao_Paulo')::date
    else v_month end;
  insert into app.ai_usage_monthly (user_id, month) values (v_user, v_month) on conflict do nothing;
  update app.ai_usage_monthly
     set reserved_microusd = reserved_microusd + p_cost_max
   where user_id = v_user and month = v_month
     and (select coalesce(sum(m.spending_microusd + m.reserved_microusd), 0) from app.ai_usage_monthly m
           where m.user_id = v_user and m.month between v_from and v_month) + p_cost_max <= e.ai_limit_microusd;
  return found;
end
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'app.create_subscription()',
    'app.current_entitlement()',
    'app.reserve_document(uuid)',
    'app.consume_document(uuid)',
    'app.release_document(uuid)',
    'app.reserve_plan_ai_cost(date, bigint)'
  ] loop
    execute format('alter function %s owner to app_privileged', f);
    execute format('revoke all on function %s from public', f);
  end loop;
end
$$;

revoke create on schema app from app_privileged;

grant execute on function
  app.current_entitlement(),
  app.reserve_document(uuid),
  app.consume_document(uuid),
  app.release_document(uuid),
  app.reserve_plan_ai_cost(date, bigint)
  to authenticated;
