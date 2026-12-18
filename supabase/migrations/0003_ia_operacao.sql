-- 0003: IA, documentos e operação (uso, idempotência, eventos) + funções security definer.
-- O authenticated só LÊ uso_ia, uso_ia_mensal, eventos, idempotencia e consentimentos; escreve por funções definer
-- (dono app_privilegiado, search_path fixo, usuário lido de auth.uid() dentro da função).

create type app.papel_mensagem as enum ('usuario', 'assistente', 'sistema');
create type app.status_proposta as enum ('pendente', 'confirmada', 'descartada', 'expirada');

create table app.conversas (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now(),
  unique (user_id, id)
);

-- Texto puro. Retenção de 90 dias (app.expurgar_expirados).
create table app.mensagens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conversa_id uuid not null,
  papel       app.papel_mensagem not null,
  texto       text not null,
  criado_em   timestamptz not null default now(),
  foreign key (user_id, conversa_id) references app.conversas (user_id, id),
  unique (user_id, id)
);
create index mensagens_conversa_idx on app.mensagens (user_id, conversa_id, criado_em);

-- O mesmo arquivo enviado duas vezes é barrado antes de gastar tokens (unique user_id + sha256).
create table app.documentos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  caminho     text not null,
  mime        text not null,
  bytes       bigint not null check (bytes > 0),
  sha256      text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  status      text not null default 'enviado' check (status in ('enviado', 'processado', 'falhou', 'apagado')),
  apagar_em   timestamptz,
  apagado_em  timestamptz,
  criado_em   timestamptz not null default now(),
  unique (user_id, sha256),
  unique (user_id, id)
);

create table app.lotes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  documento_id uuid not null,
  origem       text not null check (origem in ('foto', 'pdf')),
  criado_em    timestamptz not null default now(),
  decidido_em  timestamptz,
  foreign key (user_id, documento_id) references app.documentos (user_id, id),
  unique (user_id, id)
);

-- Proposta: rascunho validado por Zod duas vezes; NÃO afeta o Mapa até ser confirmada. Expira em 7 dias.
create table app.propostas (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lote_id               uuid,
  mensagem_id           uuid,
  status                app.status_proposta not null default 'pendente',
  dados                 jsonb not null,
  campos_faltantes      text[] not null default '{}',
  suspeita_duplicata_de uuid,
  lancamento_id         uuid,
  expira_em             timestamptz not null default (now() + interval '7 days'),
  criado_em             timestamptz not null default now(),
  check (status <> 'confirmada' or lancamento_id is not null),
  foreign key (user_id, lote_id) references app.lotes (user_id, id),
  foreign key (user_id, mensagem_id) references app.mensagens (user_id, id),
  foreign key (user_id, suspeita_duplicata_de) references app.lancamentos (user_id, id),
  foreign key (user_id, lancamento_id) references app.lancamentos (user_id, id),
  unique (user_id, id)
);
create index propostas_pendentes_idx on app.propostas (user_id, expira_em) where status = 'pendente';

alter table app.lancamentos
  add constraint lancamentos_documento_fk foreign key (user_id, documento_id) references app.documentos (user_id, id),
  add constraint lancamentos_proposta_fk foreign key (user_id, proposta_id) references app.propostas (user_id, id);

create table app.uso_ia (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rota                 text not null,
  modelo               text not null,
  tokens_entrada       integer not null default 0 check (tokens_entrada >= 0),
  tokens_saida         integer not null default 0 check (tokens_saida >= 0),
  tokens_cache_escrita integer not null default 0 check (tokens_cache_escrita >= 0),
  tokens_cache_leitura integer not null default 0 check (tokens_cache_leitura >= 0),
  custo_microusd       bigint not null default 0 check (custo_microusd >= 0),
  criado_em            timestamptz not null default now(),
  unique (user_id, id)
);
create index uso_ia_user_idx on app.uso_ia (user_id, criado_em);

create table app.uso_ia_mensal (
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mes                date not null check (extract(day from mes) = 1),
  reservado_microusd bigint not null default 0 check (reservado_microusd >= 0),
  gasto_microusd     bigint not null default 0 check (gasto_microusd >= 0),
  primary key (user_id, mes)
);

create table app.idempotencia (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chave       uuid not null,
  rota        text not null,
  status_http integer not null,
  recurso_id  uuid,
  criado_em   timestamptz not null default now(),
  primary key (user_id, chave)
);

-- Auditoria só com ids; só de inserção.
create table app.eventos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  acao        text not null,
  entidade    text not null,
  entidade_id uuid,
  criado_em   timestamptz not null default now()
);
create index eventos_user_idx on app.eventos (user_id, criado_em);

-- RLS e grants ----------------------------------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'conversas', 'mensagens', 'documentos', 'lotes', 'propostas', 'uso_ia', 'uso_ia_mensal', 'idempotencia', 'eventos'
  ] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select', t);
    execute format('grant select on app.%I to authenticated', t);
  end loop;

  foreach t in array array['conversas', 'mensagens', 'documentos', 'lotes', 'propostas'] loop
    execute format('create policy %I on app.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert', t);
    execute format('grant insert on app.%I to authenticated', t);
  end loop;

  foreach t in array array['documentos', 'lotes', 'propostas'] loop
    execute format(
      'create policy %I on app.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update', t);
  end loop;
end
$$;

grant update (status, apagar_em, apagado_em) on app.documentos to authenticated;
grant update (decidido_em) on app.lotes to authenticated;
grant update (status, dados, campos_faltantes, suspeita_duplicata_de, lancamento_id) on app.propostas to authenticated;

-- O servidor (service_role, só no expurgo de arquivos) marca o arquivo como apagado.
grant select, update (status, apagado_em) on app.documentos to service_role;
grant select on app.lotes to service_role;

-- Policies e grants do dono das funções definer.
do $$
declare
  t text;
begin
  foreach t in array array['mensagens', 'propostas', 'uso_ia', 'uso_ia_mensal', 'idempotencia', 'eventos'] loop
    execute format('create policy %I on app.%I for all to app_privilegiado using (true) with check (true)', t || '_privilegiado', t);
  end loop;
end
$$;
grant select, insert, update, delete on app.uso_ia, app.uso_ia_mensal, app.idempotencia to app_privilegiado;
grant insert on app.eventos to app_privilegiado;
grant select, delete on app.mensagens to app_privilegiado;
grant select, update on app.propostas to app_privilegiado;
grant select, delete on app.consentimentos to app_privilegiado;

-- Funções security definer ----------------------------------------------------------------------------------------
create function app.reservar_custo_ia(p_mes date, p_custo_max bigint) returns boolean
  language plpgsql security definer set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_mes    date := date_trunc('month', p_mes)::date;
  v_limite bigint;
begin
  if v_user is null then
    raise exception 'sem usuário autenticado' using errcode = '42501';
  end if;
  if p_custo_max is null or p_custo_max < 0 then
    raise exception 'custo máximo inválido' using errcode = '22023';
  end if;
  select limite_ia_mensal_microusd into v_limite from app.preferencias where user_id = v_user;
  if v_limite is null then
    return false;
  end if;
  insert into app.uso_ia_mensal (user_id, mes) values (v_user, v_mes) on conflict do nothing;
  -- Reserva atômica: 0 linhas = limite estourado.
  update app.uso_ia_mensal
     set reservado_microusd = reservado_microusd + p_custo_max
   where user_id = v_user and mes = v_mes
     and gasto_microusd + reservado_microusd + p_custo_max <= v_limite;
  return found;
end
$$;

create function app.acertar_custo_ia(p_mes date, p_reservado bigint, p_real bigint, p_uso jsonb) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_mes  date := date_trunc('month', p_mes)::date;
begin
  if v_user is null then
    raise exception 'sem usuário autenticado' using errcode = '42501';
  end if;
  if p_reservado < 0 or p_real < 0 then
    raise exception 'valores inválidos' using errcode = '22023';
  end if;
  update app.uso_ia_mensal
     set reservado_microusd = greatest(reservado_microusd - p_reservado, 0),
         gasto_microusd = gasto_microusd + p_real
   where user_id = v_user and mes = v_mes;
  insert into app.uso_ia (user_id, rota, modelo, tokens_entrada, tokens_saida, tokens_cache_escrita, tokens_cache_leitura, custo_microusd)
  values (
    v_user,
    coalesce(p_uso ->> 'rota', 'desconhecida'),
    coalesce(p_uso ->> 'modelo', 'desconhecido'),
    coalesce((p_uso ->> 'tokens_entrada')::integer, 0),
    coalesce((p_uso ->> 'tokens_saida')::integer, 0),
    coalesce((p_uso ->> 'tokens_cache_escrita')::integer, 0),
    coalesce((p_uso ->> 'tokens_cache_leitura')::integer, 0),
    p_real
  );
end
$$;

create function app.registrar_evento(p_acao text, p_entidade text, p_entidade_id uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sem usuário autenticado' using errcode = '42501';
  end if;
  insert into app.eventos (user_id, acao, entidade, entidade_id) values (auth.uid(), p_acao, p_entidade, p_entidade_id);
end
$$;

create function app.registrar_consentimento(p_versao text) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sem usuário autenticado' using errcode = '42501';
  end if;
  insert into app.consentimentos (user_id, versao_termo) values (auth.uid(), p_versao);
end
$$;

create function app.revogar_consentimento() returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sem usuário autenticado' using errcode = '42501';
  end if;
  update app.consentimentos set revogado_em = now() where user_id = auth.uid() and revogado_em is null;
end
$$;

-- Devolve a linha existente, se houver (criada = false); senão grava e devolve a nova (criada = true).
create function app.registrar_idempotencia(p_chave uuid, p_rota text, p_status integer, p_recurso uuid)
  returns table (rota text, status_http integer, recurso_id uuid, criada boolean)
  language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'sem usuário autenticado' using errcode = '42501';
  end if;
  insert into app.idempotencia (user_id, chave, rota, status_http, recurso_id)
  values (v_user, p_chave, p_rota, p_status, p_recurso)
  on conflict (user_id, chave) do nothing;
  if found then
    return query select p_rota, p_status, p_recurso, true;
  else
    return query
      select i.rota, i.status_http, i.recurso_id, false
        from app.idempotencia i where i.user_id = v_user and i.chave = p_chave;
  end if;
end
$$;

-- Retenção: mensagens 90 dias, propostas pendentes vencidas → expirada, idempotência 30 dias, uso_ia 12 meses.
create function app.expurgar_expirados() returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare
  v_mensagens bigint;
  v_propostas bigint;
  v_idempotencia bigint;
  v_uso bigint;
begin
  delete from app.mensagens where criado_em < now() - interval '90 days';
  get diagnostics v_mensagens = row_count;
  update app.propostas set status = 'expirada' where status = 'pendente' and expira_em < now();
  get diagnostics v_propostas = row_count;
  delete from app.idempotencia where criado_em < now() - interval '30 days';
  get diagnostics v_idempotencia = row_count;
  delete from app.uso_ia where criado_em < now() - interval '12 months';
  get diagnostics v_uso = row_count;
  return jsonb_build_object('mensagens', v_mensagens, 'propostas', v_propostas, 'idempotencia', v_idempotencia, 'uso_ia', v_uso);
end
$$;

-- CREATE temporário: ALTER ... OWNER exige que o novo dono possa criar no schema (ver 0001).
grant create on schema app to app_privilegiado;

do $$
declare
  f text;
begin
  foreach f in array array[
    'app.reservar_custo_ia(date, bigint)',
    'app.acertar_custo_ia(date, bigint, bigint, jsonb)',
    'app.registrar_evento(text, text, uuid)',
    'app.registrar_consentimento(text)',
    'app.revogar_consentimento()',
    'app.registrar_idempotencia(uuid, text, integer, uuid)',
    'app.expurgar_expirados()'
  ] loop
    execute format('alter function %s owner to app_privilegiado', f);
    execute format('revoke all on function %s from public', f);
  end loop;
end
$$;

revoke create on schema app from app_privilegiado;

grant execute on function
  app.reservar_custo_ia(date, bigint),
  app.acertar_custo_ia(date, bigint, bigint, jsonb),
  app.registrar_evento(text, text, uuid),
  app.registrar_consentimento(text),
  app.revogar_consentimento(),
  app.registrar_idempotencia(uuid, text, integer, uuid)
  to authenticated;
grant execute on function app.expurgar_expirados() to service_role;

-- Storage: bucket privado `documentos`, caminho {user_id}/{documento_id}. A URL de upload é assinada com o JWT do usuário.
insert into storage.buckets (id, name, public) values ('documentos', 'documentos', false) on conflict (id) do nothing;

create policy documentos_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy documentos_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);
