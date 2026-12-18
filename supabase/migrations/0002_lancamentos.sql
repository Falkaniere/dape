-- 0002: lançamentos, parcelas, compromissos, dívidas, rendas, terceiros e valores a receber.
-- Mesmas convenções da 0001. `lancamentos` é a tabela de fatos (um fluxo único para o core e para a dedup).

create type app.tipo_lancamento as enum
  ('despesa', 'receita', 'transferencia', 'pagamento_fatura', 'pagamento_divida', 'estorno');
create type app.origem_lancamento as enum ('manual', 'chat', 'foto', 'pdf', 'ofx', 'csv', 'open_finance');
create type app.recorrencia as enum ('mensal', 'anual', 'unica');
create type app.tipo_renda as enum ('fixa', 'pontual', 'variavel');

-- Dívidas que crescem (rotativo, cheque especial, empréstimo atrasado). O saldo vem de saldos_informados.
create table app.dividas (
  id                           uuid primary key default gen_random_uuid(),
  user_id                      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo                         text not null check (tipo in ('rotativo', 'cheque_especial', 'emprestimo', 'financiamento', 'outro')),
  credor                       text not null check (length(btrim(credor)) between 1 and 80),
  taxa_mensal_ppm              integer check (taxa_mensal_ppm >= 0),
  pagamento_planejado_centavos bigint check (pagamento_planejado_centavos >= 0),
  dia_vencimento               integer check (dia_vencimento between 1 and 31),
  prioridade                   integer not null default 0,
  quitada_em                   date,
  criado_em                    timestamptz not null default now(),
  unique (user_id, id)
);

alter table app.saldos_informados
  add constraint saldos_informados_divida_fk
  foreign key (user_id, divida_id) references app.dividas (user_id, id);

-- As ocorrências não são gravadas: o core as gera mês a mês. O pagamento é um lançamento com compromisso_id + competencia.
create table app.compromissos (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  descricao       text not null check (length(btrim(descricao)) between 1 and 120),
  valor_centavos  bigint not null check (valor_centavos > 0),
  recorrencia     app.recorrencia not null,
  dia_vencimento  integer not null check (dia_vencimento between 1 and 31),
  mes_vencimento  integer check (mes_vencimento between 1 and 12),
  inicio          date not null,
  fim             date,
  conta_id        uuid,
  cartao_id       uuid,
  arquivado_em    timestamptz,
  criado_em       timestamptz not null default now(),
  check ((recorrencia = 'anual') = (mes_vencimento is not null)),
  check (fim is null or fim >= inicio),
  check (num_nonnulls(conta_id, cartao_id) <= 1),
  foreign key (user_id, conta_id) references app.contas (user_id, id),
  foreign key (user_id, cartao_id) references app.cartoes (user_id, id),
  unique (user_id, id)
);

create table app.rendas (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo           app.tipo_renda not null,
  descricao      text not null default '',
  valor_centavos bigint check (valor_centavos > 0),
  piso_centavos  bigint check (piso_centavos >= 0),
  dia            integer check (dia between 1 and 31),
  competencia    date check (extract(day from competencia) = 1),
  inicio         date not null,
  fim            date,
  conta_id       uuid not null,
  arquivada_em   timestamptz,
  criado_em      timestamptz not null default now(),
  check (fim is null or fim >= inicio),
  check (
    case tipo
      when 'fixa' then valor_centavos is not null and dia is not null and piso_centavos is null and competencia is null
      when 'pontual' then valor_centavos is not null and competencia is not null and piso_centavos is null
      when 'variavel' then piso_centavos is not null and valor_centavos is null and competencia is null
    end
  ),
  foreign key (user_id, conta_id) references app.contas (user_id, id),
  unique (user_id, id)
);

-- Só apelido: nada de CPF ou telefone.
create table app.terceiros (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  apelido   text not null check (length(btrim(apelido)) between 1 and 60),
  criado_em timestamptz not null default now(),
  unique (user_id, id)
);

-- documento_id e proposta_id ganham FK na 0003 (as tabelas ainda não existem).
create table app.lancamentos (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo                 app.tipo_lancamento not null,
  valor_centavos       bigint not null check (valor_centavos > 0),
  valor_total_centavos bigint not null,
  data                 date not null,
  descricao            text not null default '',
  categoria            text,
  conta_id             uuid,
  cartao_id            uuid,
  conta_destino_id     uuid,
  fatura_id            uuid,
  divida_id            uuid,
  compromisso_id       uuid,
  competencia          date check (extract(day from competencia) = 1),
  renda_id             uuid,
  a_receber_id         uuid,
  estorna_id           uuid,
  duplicata_de_id      uuid,
  parcelas             integer not null default 1 check (parcelas >= 1),
  juros_ppm            integer check (juros_ppm >= 0),
  origem               app.origem_lancamento not null default 'manual',
  id_externo           text,
  documento_id         uuid,
  proposta_id          uuid,
  criado_em            timestamptz not null default now(),
  desfeito_em          timestamptz,
  check (valor_total_centavos >= valor_centavos),
  check (num_nonnulls(compromisso_id, renda_id) <= 1),
  check ((compromisso_id is not null or renda_id is not null) = (competencia is not null)),
  constraint lancamentos_tipo_coerente check (
    case tipo
      when 'despesa' then num_nonnulls(conta_id, cartao_id) = 1
      when 'receita' then conta_id is not null
      when 'transferencia' then conta_id is not null and conta_destino_id is not null and conta_id <> conta_destino_id
      when 'pagamento_fatura' then conta_id is not null and fatura_id is not null
      when 'pagamento_divida' then conta_id is not null and divida_id is not null
      when 'estorno' then estorna_id is not null
    end
  ),
  foreign key (user_id, conta_id) references app.contas (user_id, id),
  foreign key (user_id, cartao_id) references app.cartoes (user_id, id),
  foreign key (user_id, conta_destino_id) references app.contas (user_id, id),
  foreign key (user_id, fatura_id) references app.faturas (user_id, id),
  foreign key (user_id, divida_id) references app.dividas (user_id, id),
  foreign key (user_id, compromisso_id) references app.compromissos (user_id, id),
  foreign key (user_id, renda_id) references app.rendas (user_id, id),
  foreign key (user_id, estorna_id) references app.lancamentos (user_id, id),
  foreign key (user_id, duplicata_de_id) references app.lancamentos (user_id, id),
  unique (user_id, id)
);

create unique index lancamentos_origem_id_externo_uq
  on app.lancamentos (user_id, origem, id_externo) where id_externo is not null;
create unique index lancamentos_ocorrencia_compromisso_uq
  on app.lancamentos (user_id, compromisso_id, competencia)
  where compromisso_id is not null and desfeito_em is null;
create index lancamentos_data_idx on app.lancamentos (user_id, data) where desfeito_em is null;

create table app.a_receber (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  terceiro_id     uuid not null,
  lancamento_id   uuid not null,
  valor_centavos  bigint check (valor_centavos > 0),
  data_combinada  date,
  quitado_em      date,
  criado_em       timestamptz not null default now(),
  foreign key (user_id, terceiro_id) references app.terceiros (user_id, id),
  foreign key (user_id, lancamento_id) references app.lancamentos (user_id, id),
  unique (user_id, id)
);

alter table app.lancamentos
  add constraint lancamentos_a_receber_fk
  foreign key (user_id, a_receber_id) references app.a_receber (user_id, id);

create table app.parcelas (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lancamento_id  uuid not null,
  numero         integer not null check (numero >= 1),
  total          integer not null check (total >= 1),
  valor_centavos bigint not null check (valor_centavos > 0),
  fatura_id      uuid,
  vence_em       date,
  competencia    date not null check (extract(day from competencia) = 1),
  criado_em      timestamptz not null default now(),
  check (numero <= total),
  foreign key (user_id, lancamento_id) references app.lancamentos (user_id, id),
  foreign key (user_id, fatura_id) references app.faturas (user_id, id),
  unique (user_id, lancamento_id, numero),
  unique (user_id, id)
);

-- Soma das parcelas = valor total do lançamento, conferida no commit.
create function app.checar_soma_parcelas() returns trigger
  language plpgsql set search_path = ''
as $$
declare
  v_total bigint;
  v_soma  bigint;
begin
  select valor_total_centavos into v_total
    from app.lancamentos where user_id = new.user_id and id = new.lancamento_id;
  if not found then
    return null;
  end if;
  select sum(valor_centavos) into v_soma
    from app.parcelas where user_id = new.user_id and lancamento_id = new.lancamento_id;
  if v_soma <> v_total then
    raise exception 'a soma das parcelas (%) difere do valor total do lançamento (%)', v_soma, v_total
      using errcode = '23514';
  end if;
  return null;
end
$$;

revoke all on function app.checar_soma_parcelas() from public;

create constraint trigger parcelas_soma
  after insert or update on app.parcelas
  deferrable initially deferred
  for each row execute function app.checar_soma_parcelas();

-- versao_dados: sobe a cada insert/update nas tabelas de fatos (base do ETag do Mapa).
create function app.incrementar_versao_dados() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  update app.usuarios set versao_dados = versao_dados + 1 where user_id = new.user_id;
  return null;
end
$$;
-- CREATE temporário: ALTER ... OWNER exige que o novo dono possa criar no schema (ver 0001).
grant create on schema app to app_privilegiado;
alter function app.incrementar_versao_dados() owner to app_privilegiado;
revoke create on schema app from app_privilegiado;
revoke all on function app.incrementar_versao_dados() from public;

do $$
declare
  t text;
begin
  foreach t in array array[
    'contas', 'saldos_informados', 'cartoes', 'faturas', 'dividas', 'compromissos', 'rendas', 'terceiros',
    'lancamentos', 'a_receber', 'parcelas'
  ] loop
    execute format(
      'create trigger %I after insert or update on app.%I for each row execute function app.incrementar_versao_dados()',
      t || '_versao_dados', t);
  end loop;
end
$$;

-- RLS e grants -------------------------------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['dividas', 'compromissos', 'rendas', 'terceiros', 'lancamentos', 'a_receber', 'parcelas'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select', t);
    execute format('create policy %I on app.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert', t);
    execute format('grant select, insert on app.%I to authenticated', t);
    if t <> 'parcelas' then
      execute format(
        'create policy %I on app.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
        t || '_update', t);
    end if;
  end loop;
end
$$;

-- Imutabilidade por grant de coluna: corrigir um lançamento é desfazer e criar outro.
grant update (desfeito_em) on app.lancamentos to authenticated;
grant update (taxa_mensal_ppm, pagamento_planejado_centavos, dia_vencimento, prioridade, quitada_em) on app.dividas to authenticated;
grant update (fim, arquivado_em) on app.compromissos to authenticated;
grant update (fim, arquivada_em) on app.rendas to authenticated;
grant update (apelido) on app.terceiros to authenticated;
grant update (valor_centavos, data_combinada, quitado_em) on app.a_receber to authenticated;
