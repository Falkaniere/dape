#!/usr/bin/env bash
# Roda os testes de banco (pgTAP) contra um Postgres com o shim do Supabase.
#
# Uso: scripts/db-test.sh [arquivos .sql de teste...]   (padrão: supabase/tests/*.sql)
#
# Variáveis:
#   DATABASE_URL_TESTE  URL (postgresql://usuario:senha@host:porta/qualquer) de um Postgres já rodando, com superusuário.
#                       O script recria o banco `dape_teste` nele.
#   Sem ela, sobe um Postgres local descartável num diretório temporário (initdb como usuário `postgres`).
#   PGTAP_INSTALAR=0    não tenta instalar o pgTAP via apt.
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RAIZ"
BANCO="dape_teste"
PORTA="${PORTA_PG_TESTE:-54329}"
TEMP_PG=""

limpar() {
  if [[ -n "$TEMP_PG" && -d "$TEMP_PG" ]]; then
    runuser -u postgres -- "$BIN_PG/pg_ctl" -D "$TEMP_PG/dados" -m immediate stop >/dev/null 2>&1 || true
    rm -rf "$TEMP_PG"
  fi
}
trap limpar EXIT

if [[ -z "${DATABASE_URL_TESTE:-}" ]]; then
  BIN_PG="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
  [[ -n "$BIN_PG" ]] || { echo "Postgres não encontrado (instale postgresql ou defina DATABASE_URL_TESTE)." >&2; exit 2; }
  VERSAO="$(basename "$(dirname "$BIN_PG")")"
  if [[ ! -f "/usr/share/postgresql/$VERSAO/extension/pgtap.control" && "${PGTAP_INSTALAR:-1}" == "1" ]]; then
    apt-get install -y "postgresql-$VERSAO-pgtap" libtap-parser-sourcehandler-pgtap-perl >/dev/null
  fi
  TEMP_PG="$(mktemp -d)"
  chown postgres:postgres "$TEMP_PG"
  runuser -u postgres -- "$BIN_PG/initdb" -D "$TEMP_PG/dados" -A trust -U postgres >/dev/null
  runuser -u postgres -- "$BIN_PG/pg_ctl" -D "$TEMP_PG/dados" -o "-p $PORTA -k $TEMP_PG -c listen_addresses=''" -w start >/dev/null
  export PGHOST="$TEMP_PG" PGPORT="$PORTA" PGUSER=postgres
else
  # Extrai host, porta, usuário e senha da URL para os clientes (psql e pg_prove) via variáveis PG*.
  eval "$(python3 - "$DATABASE_URL_TESTE" <<'PY'
import sys, urllib.parse as u, shlex
r = u.urlparse(sys.argv[1])
q = dict(u.parse_qsl(r.query))
pares = {"PGHOST": q.get("host", r.hostname or ""), "PGPORT": str(r.port or 5432),
         "PGUSER": u.unquote(r.username or ""), "PGPASSWORD": u.unquote(r.password or "")}
for k, v in pares.items():
    if v: print(f"export {k}={shlex.quote(v)}")
PY
)"
fi

psql -d postgres -v ON_ERROR_STOP=1 -q -c "drop database if exists $BANCO with (force)" -c "create database $BANCO"
psql -d "$BANCO" -v ON_ERROR_STOP=1 -q -c "create extension if not exists pgtap"
psql -d "$BANCO" -v ON_ERROR_STOP=1 -q -f supabase/tests/shim/auth-shim.sql
for migration in $(ls supabase/migrations/*.sql 2>/dev/null | sort); do
  echo "→ aplicando $migration"
  psql -d "$BANCO" -v ON_ERROR_STOP=1 -q -f "$migration"
done

if [[ $# -gt 0 ]]; then ARQUIVOS=("$@"); else mapfile -t ARQUIVOS < <(ls supabase/tests/*.sql | sort); fi
pg_prove --dbname "$BANCO" --verbose "${ARQUIVOS[@]}"
