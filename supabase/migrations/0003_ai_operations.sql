-- 0003: AI, documents and operations (usage, idempotency, events) + security definer functions.
-- authenticated only READS ai_usage, ai_usage_monthly, events, idempotency_keys and consents; it writes through definer functions
-- (owner app_privileged, fixed search_path, user read from auth.uid() inside the function).

create type app.message_role as enum ('user', 'assistant', 'system');
create type app.proposal_status as enum ('pending', 'confirmed', 'discarded', 'expired');

create table app.conversations (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

-- Plain text. 90-day retention (app.purge_expired).
create table app.messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conversation_id uuid not null,
  role       app.message_role not null,
  text       text not null,
  created_at   timestamptz not null default now(),
  foreign key (user_id, conversation_id) references app.conversations (user_id, id),
  unique (user_id, id)
);
create index conversation_messages_idx on app.messages (user_id, conversation_id, created_at);

-- The same file uploaded twice is blocked before spending tokens (unique user_id + sha256).
create table app.documents (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  path     text not null,
  mime        text not null,
  bytes       bigint not null check (bytes > 0),
  sha256      text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  status      text not null default 'uploaded' check (status in ('uploaded', 'processed', 'failed', 'deleted')),
  delete_at   timestamptz,
  deleted_at  timestamptz,
  created_at   timestamptz not null default now(),
  unique (user_id, sha256),
  unique (user_id, id)
);

create table app.batches (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document_id uuid not null,
  source       text not null check (source in ('photo', 'pdf')),
  created_at    timestamptz not null default now(),
  decided_at  timestamptz,
  foreign key (user_id, document_id) references app.documents (user_id, id),
  unique (user_id, id)
);

-- Proposal: draft validated by Zod twice; does NOT affect the Map until confirmed. Expires in 7 days.
create table app.proposals (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid() references auth.users (id) on delete cascade,
  batch_id               uuid,
  message_id           uuid,
  status                app.proposal_status not null default 'pending',
  data                 jsonb not null,
  missing_fields      text[] not null default '{}',
  suspected_duplicate_of uuid,
  transaction_id         uuid,
  expires_at             timestamptz not null default (now() + interval '7 days'),
  created_at             timestamptz not null default now(),
  check (status <> 'confirmed' or transaction_id is not null),
  foreign key (user_id, batch_id) references app.batches (user_id, id),
  foreign key (user_id, message_id) references app.messages (user_id, id),
  foreign key (user_id, suspected_duplicate_of) references app.transactions (user_id, id),
  foreign key (user_id, transaction_id) references app.transactions (user_id, id),
  unique (user_id, id)
);
create index pending_proposals_idx on app.proposals (user_id, expires_at) where status = 'pending';

alter table app.transactions
  add constraint document_transactions_fk foreign key (user_id, document_id) references app.documents (user_id, id),
  add constraint proposal_transactions_fk foreign key (user_id, proposal_id) references app.proposals (user_id, id);

create table app.ai_usage (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  route                 text not null,
  model               text not null,
  tokens_input       integer not null default 0 check (tokens_input >= 0),
  tokens_output         integer not null default 0 check (tokens_output >= 0),
  tokens_cache_write integer not null default 0 check (tokens_cache_write >= 0),
  tokens_cache_read integer not null default 0 check (tokens_cache_read >= 0),
  cost_microusd       bigint not null default 0 check (cost_microusd >= 0),
  created_at            timestamptz not null default now(),
  unique (user_id, id)
);
create index ai_usage_user_idx on app.ai_usage (user_id, created_at);

create table app.ai_usage_monthly (
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month                date not null check (extract(day from month) = 1),
  reserved_microusd bigint not null default 0 check (reserved_microusd >= 0),
  spending_microusd     bigint not null default 0 check (spending_microusd >= 0),
  primary key (user_id, month)
);

create table app.idempotency_keys (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key       uuid not null,
  route        text not null,
  status_http integer not null,
  resource_id  uuid,
  created_at   timestamptz not null default now(),
  primary key (user_id, key)
);

-- Audit with ids only; insert-only.
create table app.events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  action        text not null,
  entity    text not null,
  entity_id uuid,
  created_at   timestamptz not null default now()
);
create index events_user_idx on app.events (user_id, created_at);

-- RLS e grants ----------------------------------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'conversations', 'messages', 'documents', 'batches', 'proposals', 'ai_usage', 'ai_usage_monthly', 'idempotency_keys', 'events'
  ] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select', t);
    execute format('grant select on app.%I to authenticated', t);
  end loop;

  foreach t in array array['conversations', 'messages', 'documents', 'batches', 'proposals'] loop
    execute format('create policy %I on app.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert', t);
    execute format('grant insert on app.%I to authenticated', t);
  end loop;

  foreach t in array array['documents', 'batches', 'proposals'] loop
    execute format(
      'create policy %I on app.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update', t);
  end loop;
end
$$;

grant update (status, delete_at, deleted_at) on app.documents to authenticated;
grant update (decided_at) on app.batches to authenticated;
grant update (status, data, missing_fields, suspected_duplicate_of, transaction_id) on app.proposals to authenticated;

-- The server (service_role, only in the file purge) marks the file as deleted.
grant select, update (status, deleted_at) on app.documents to service_role;
grant select on app.batches to service_role;

-- Policies and grants of the definer functions' owner.
do $$
declare
  t text;
begin
  foreach t in array array['messages', 'proposals', 'ai_usage', 'ai_usage_monthly', 'idempotency_keys', 'events'] loop
    execute format('create policy %I on app.%I for all to app_privileged using (true) with check (true)', t || '_privileged', t);
  end loop;
end
$$;
grant select, insert, update, delete on app.ai_usage, app.ai_usage_monthly, app.idempotency_keys to app_privileged;
grant insert on app.events to app_privileged;
grant select, delete on app.messages to app_privileged;
grant select, update on app.proposals to app_privileged;
grant select, delete on app.consents to app_privileged;

-- Security definer functions --------------------------------------------------------------------------------------
create function app.reserve_ai_cost(p_month date, p_cost_max bigint) returns boolean
  language plpgsql security definer set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_month    date := date_trunc('month', p_month)::date;
  v_limit bigint;
begin
  if v_user is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  if p_cost_max is null or p_cost_max < 0 then
    raise exception 'invalid maximum cost' using errcode = '22023';
  end if;
  select monthly_ai_limit_microusd into v_limit from app.preferences where user_id = v_user;
  if v_limit is null then
    return false;
  end if;
  insert into app.ai_usage_monthly (user_id, month) values (v_user, v_month) on conflict do nothing;
  -- Atomic reservation: 0 rows = limit exceeded.
  update app.ai_usage_monthly
     set reserved_microusd = reserved_microusd + p_cost_max
   where user_id = v_user and month = v_month
     and spending_microusd + reserved_microusd + p_cost_max <= v_limit;
  return found;
end
$$;

create function app.settle_ai_cost(p_month date, p_reserved bigint, p_real bigint, p_usage jsonb) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_month  date := date_trunc('month', p_month)::date;
begin
  if v_user is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  if p_reserved < 0 or p_real < 0 then
    raise exception 'invalid values' using errcode = '22023';
  end if;
  update app.ai_usage_monthly
     set reserved_microusd = greatest(reserved_microusd - p_reserved, 0),
         spending_microusd = spending_microusd + p_real
   where user_id = v_user and month = v_month;
  insert into app.ai_usage (user_id, route, model, tokens_input, tokens_output, tokens_cache_write, tokens_cache_read, cost_microusd)
  values (
    v_user,
    coalesce(p_usage ->> 'route', 'unknown'),
    coalesce(p_usage ->> 'model', 'unknown'),
    coalesce((p_usage ->> 'tokens_input')::integer, 0),
    coalesce((p_usage ->> 'tokens_output')::integer, 0),
    coalesce((p_usage ->> 'tokens_cache_write')::integer, 0),
    coalesce((p_usage ->> 'tokens_cache_read')::integer, 0),
    p_real
  );
end
$$;

create function app.record_event(p_action text, p_entity text, p_entity_id uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  insert into app.events (user_id, action, entity, entity_id) values (auth.uid(), p_action, p_entity, p_entity_id);
end
$$;

create function app.record_consent(p_version text) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  insert into app.consents (user_id, terms_version) values (auth.uid(), p_version);
end
$$;

create function app.revoke_consent() returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  update app.consents set revoked_at = now() where user_id = auth.uid() and revoked_at is null;
end
$$;

-- Returns the existing row, if any (created = false); otherwise stores and returns the new one (created = true).
create function app.record_idempotency(p_key uuid, p_route text, p_status integer, p_resource uuid)
  returns table (route text, status_http integer, resource_id uuid, created boolean)
  language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'no authenticated user' using errcode = '42501';
  end if;
  insert into app.idempotency_keys (user_id, key, route, status_http, resource_id)
  values (v_user, p_key, p_route, p_status, p_resource)
  on conflict (user_id, key) do nothing;
  if found then
    return query select p_route, p_status, p_resource, true;
  else
    return query
      select i.route, i.status_http, i.resource_id, false
        from app.idempotency_keys i where i.user_id = v_user and i.key = p_key;
  end if;
end
$$;

-- Retention: messages 90 days, expired pending proposals → expired, idempotency 30 days, ai_usage 12 months.
create function app.purge_expired() returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare
  v_messages bigint;
  v_proposals bigint;
  v_idempotency bigint;
  v_usage bigint;
begin
  delete from app.messages where created_at < now() - interval '90 days';
  get diagnostics v_messages = row_count;
  update app.proposals set status = 'expired' where status = 'pending' and expires_at < now();
  get diagnostics v_proposals = row_count;
  delete from app.idempotency_keys where created_at < now() - interval '30 days';
  get diagnostics v_idempotency = row_count;
  delete from app.ai_usage where created_at < now() - interval '12 months';
  get diagnostics v_usage = row_count;
  return jsonb_build_object('messages', v_messages, 'proposals', v_proposals, 'idempotency_keys', v_idempotency, 'ai_usage', v_usage);
end
$$;

-- Temporary CREATE: ALTER ... OWNER requires the new owner to be able to create in the schema (see 0001).
grant create on schema app to app_privileged;

do $$
declare
  f text;
begin
  foreach f in array array[
    'app.reserve_ai_cost(date, bigint)',
    'app.settle_ai_cost(date, bigint, bigint, jsonb)',
    'app.record_event(text, text, uuid)',
    'app.record_consent(text)',
    'app.revoke_consent()',
    'app.record_idempotency(uuid, text, integer, uuid)',
    'app.purge_expired()'
  ] loop
    execute format('alter function %s owner to app_privileged', f);
    execute format('revoke all on function %s from public', f);
  end loop;
end
$$;

revoke create on schema app from app_privileged;

grant execute on function
  app.reserve_ai_cost(date, bigint),
  app.settle_ai_cost(date, bigint, bigint, jsonb),
  app.record_event(text, text, uuid),
  app.record_consent(text),
  app.revoke_consent(),
  app.record_idempotency(uuid, text, integer, uuid)
  to authenticated;
grant execute on function app.purge_expired() to service_role;

-- Storage: private bucket `documents`, path {user_id}/{document_id}. The upload URL is signed with the user's JWT.
insert into storage.buckets (id, name, public) values ('documents', 'documents', false) on conflict (id) do nothing;

create policy documents_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy documents_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
