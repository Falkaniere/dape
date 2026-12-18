-- 0001: identidade, contas, cartões e faturas.
-- Convenções (docs/plano.md §3): schema `app` fora da Data API; user_id em toda tabela; dinheiro em bigint de
-- centavos; FKs compostas (user_id, x_id) para impedir referência entre inquilinos; RLS habilitada e FORÇADA;
-- escrita só por grants de coluna; nada é apagado no uso normal (arquivar/desfazer).

create schema if not exists app;

-- Dono das funções security definer (sem login). As funções acessam as tabelas por policies próprias
-- (`to app_privilegiado`), porque o `postgres` do Supabase não é superusuário e não pode dar BYPASSRLS.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_privilegiado') then
    create role app_privilegiado nologin noinherit;
  end if;
end
$$;

-- O executor da migration precisa poder entregar a propriedade das funções ao papel.
do $$
begin
  execute format('grant app_privilegiado to %I', current_user);
exception when others then
  null;
end
$$;

-- Nada em `app` para anon nem para o público; authenticated recebe só o que é concedido tabela a tabela.
revoke all on schema app from public, anon;
grant usage on schema app to authenticated, service_role, app_privilegiado;
alter default privileges in schema app revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema app revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges in schema app revoke execute on functions from public, anon, authenticated, service_role;

-- Supabase hospedado: o `postgres` não é superusuário e não tem grant option em `auth`, então os dois GRANTs abaixo
-- viram só um aviso lá (funcionam no Postgres local dos testes). O app_privilegiado herda USAGE em `auth` de `anon`,
-- o papel com menos privilégios que já o tem; sem isso, auth.uid() falha dentro das funções definer.
grant usage on schema auth to app_privilegiado;
grant execute on function auth.uid() to app_privilegiado;
grant anon to app_privilegiado with inherit true, set false;

-- ALTER FUNCTION ... OWNER exige que o novo dono tenha CREATE no schema (o superusuário pula essa checagem; o
-- `postgres` hospedado, não). O CREATE vale só durante a migration: é revogado no fim do arquivo.
grant create on schema app to app_privilegiado;

-- Enums ----------------------------------------------------------------------------------------------------------
create type app.tipo_conta as enum ('corrente', 'poupanca', 'dinheiro', 'reserva', 'investimento');
create type app.estrategia_sobra as enum ('avalanche', 'ordem_manual');

-- Identidade e preferências ---------------------------------------------------------------------------------------
create table app.usuarios (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  nome_exibicao text,
  versao_dados  bigint not null default 0,
  criado_em     timestamptz not null default now()
);

create table app.preferencias (
  user_id                   uuid primary key references auth.users (id) on delete cascade,
  estrategia_sobra          app.estrategia_sobra not null default 'avalanche',
  gasto_diario_centavos     bigint not null default 0 check (gasto_diario_centavos >= 0),
  data_alvo                 date,
  limite_ia_mensal_microusd bigint not null default 2000000 check (limite_ia_mensal_microusd >= 0)
);

create table app.consentimentos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  versao_termo text not null check (length(btrim(versao_termo)) > 0),
  aceito_em    timestamptz not null default now(),
  revogado_em  timestamptz
);
create index consentimentos_user_idx on app.consentimentos (user_id, aceito_em desc);

-- Dinheiro ---------------------------------------------------------------------------------------------------------
create table app.contas (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome             text not null check (length(btrim(nome)) between 1 and 80),
  tipo             app.tipo_conta not null,
  entra_no_caixa   boolean not null default true,
  entra_na_posicao boolean not null default true,
  arquivada_em     timestamptz,
  criado_em        timestamptz not null default now(),
  unique (user_id, id)
);

-- Âncora: saldo = última âncora + lançamentos posteriores. Pode ser negativo (cheque especial) ou zero.
-- A FK de divida_id para app.dividas é criada na migration 0002 (a tabela ainda não existe).
create table app.saldos_informados (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conta_id       uuid,
  divida_id      uuid,
  data           date not null,
  valor_centavos bigint not null,
  origem         text not null default 'manual',
  criado_em      timestamptz not null default now(),
  check (num_nonnulls(conta_id, divida_id) = 1),
  foreign key (user_id, conta_id) references app.contas (user_id, id),
  unique (user_id, id)
);
create index saldos_informados_conta_idx on app.saldos_informados (user_id, conta_id, data);
create index saldos_informados_divida_idx on app.saldos_informados (user_id, divida_id, data);

create table app.cartoes (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome               text not null check (length(btrim(nome)) between 1 and 80),
  dia_fechamento     integer not null check (dia_fechamento between 1 and 31),
  dia_vencimento     integer not null check (dia_vencimento between 1 and 31),
  conta_pagamento_id uuid not null,
  arquivado_em       timestamptz,
  criado_em          timestamptz not null default now(),
  foreign key (user_id, conta_pagamento_id) references app.contas (user_id, id),
  unique (user_id, id)
);

create table app.faturas (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cartao_id               uuid not null,
  competencia             date not null check (extract(day from competencia) = 1),
  fecha_em                date not null,
  vence_em                date not null,
  total_informado_centavos bigint check (total_informado_centavos >= 0),
  criado_em               timestamptz not null default now(),
  foreign key (user_id, cartao_id) references app.cartoes (user_id, id),
  unique (user_id, cartao_id, competencia),
  unique (user_id, id)
);

-- RLS: habilitada e forçada; policies com (select auth.uid()), avaliado uma vez por statement.
do $$
declare
  t text;
begin
  foreach t in array array[
    'usuarios', 'preferencias', 'consentimentos', 'contas', 'saldos_informados', 'cartoes', 'faturas'
  ] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format(
      'create policy %I on app.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_select', t);
  end loop;

  foreach t in array array['consentimentos', 'contas', 'saldos_informados', 'cartoes', 'faturas'] loop
    -- consentimentos: o authenticated só lê; a escrita é por função definer (0003). A policy de insert
    -- existe para as tabelas em que o usuário insere direto.
    if t <> 'consentimentos' then
      execute format(
        'create policy %I on app.%I for insert to authenticated with check (user_id = (select auth.uid()))',
        t || '_insert', t);
    end if;
  end loop;

  foreach t in array array['contas', 'cartoes', 'faturas'] loop
    execute format(
      'create policy %I on app.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update', t);
  end loop;
end
$$;

create policy usuarios_update on app.usuarios for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy preferencias_update on app.preferencias for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Funções definer (criar usuário, travar usuário, versão dos dados e IA) escrevem como app_privilegiado.
create policy usuarios_privilegiado on app.usuarios for all to app_privilegiado using (true) with check (true);
create policy preferencias_privilegiado on app.preferencias for all to app_privilegiado using (true) with check (true);
create policy consentimentos_privilegiado on app.consentimentos for all to app_privilegiado using (true) with check (true);

-- Grants mínimos. Imutabilidade por grants de coluna: sem update de valores, só dos campos editáveis.
grant select on app.usuarios, app.preferencias, app.consentimentos, app.contas, app.saldos_informados,
  app.cartoes, app.faturas to authenticated;
grant insert on app.contas, app.saldos_informados, app.cartoes, app.faturas to authenticated;
grant update (nome_exibicao) on app.usuarios to authenticated;
grant update (estrategia_sobra, gasto_diario_centavos, data_alvo) on app.preferencias to authenticated;
grant update (nome, arquivada_em) on app.contas to authenticated;
grant update (nome, dia_fechamento, dia_vencimento, arquivado_em) on app.cartoes to authenticated;
grant update (fecha_em, vence_em, total_informado_centavos) on app.faturas to authenticated;

grant select, insert, update on app.usuarios, app.preferencias, app.consentimentos to app_privilegiado;

-- Trigger: todo usuário novo do Auth ganha linha em usuarios e preferencias.
create function app.criar_usuario() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  insert into app.usuarios (user_id) values (new.id) on conflict do nothing;
  insert into app.preferencias (user_id) values (new.id) on conflict do nothing;
  return new;
end
$$;
alter function app.criar_usuario() owner to app_privilegiado;
revoke all on function app.criar_usuario() from public;

create trigger criar_usuario_apos_insert_em_auth_users
  after insert on auth.users
  for each row execute function app.criar_usuario();

-- Lock por usuário: toda transação de escrita começa aqui, serializando as escritas do mesmo usuário.
create function app.travar_usuario() returns void
  language sql security definer set search_path = ''
as $$
  select 1 from app.usuarios where user_id = auth.uid() for update
$$;
alter function app.travar_usuario() owner to app_privilegiado;
revoke all on function app.travar_usuario() from public;
grant execute on function app.travar_usuario() to authenticated;

revoke create on schema app from app_privilegiado;
