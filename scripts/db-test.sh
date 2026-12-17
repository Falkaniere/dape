#!/usr/bin/env bash
# Roda os testes de banco (pgTAP) contra um Postgres com o shim do Supabase e as migrations aplicadas.
#
# Uso: scripts/db-test.sh [arquivos .sql de teste...]   (padrão: supabase/tests/*.sql, menos o shim)
#
# Sem DATABASE_URL_TESTE, sobe um Postgres local descartável (scripts/pg-temp.sh).
# Com DATABASE_URL_TESTE (postgresql://usuario:senha@host:porta/qualquer, superusuário), recria o banco `dape_teste`
# no servidor indicado e roda nele.
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RAIZ"
BANCO="dape_teste"
DIR_TEMP=""

limpar() { [[ -z "$DIR_TEMP" ]] || "$RAIZ/scripts/pg-temp.sh" stop "$DIR_TEMP"; }
trap limpar EXIT

if [[ -z "${DATABASE_URL_TESTE:-}" ]]; then
  SAIDA="$("$RAIZ/scripts/pg-temp.sh" start)"
  DIR_TEMP="$(sed -n 's/^DIRETORIO=//p' <<<"$SAIDA")"
  URL="$(sed -n 's/^DATABASE_URL_TESTE=//p' <<<"$SAIDA")"
else
  # Servidor externo: extrai host/porta/usuário/senha para os clientes (psql e pg_prove) via variáveis PG*.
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
  psql -d postgres -v ON_ERROR_STOP=1 -q -c "drop database if exists $BANCO with (force)" -c "create database $BANCO"
  psql -d "$BANCO" -v ON_ERROR_STOP=1 -q -c "create extension if not exists pgtap"
  psql -d "$BANCO" -v ON_ERROR_STOP=1 -q -f supabase/tests/shim/auth-shim.sql
  for migration in $(ls supabase/migrations/*.sql 2>/dev/null | sort); do
    echo "→ aplicando $migration"
    psql -d "$BANCO" -v ON_ERROR_STOP=1 -q -f "$migration"
  done
  URL="postgresql://${PGUSER:-postgres}@${PGHOST:-localhost}:${PGPORT:-5432}/$BANCO"
fi

if [[ $# -gt 0 ]]; then ARQUIVOS=("$@"); else mapfile -t ARQUIVOS < <(ls supabase/tests/*.sql | sort); fi
pg_prove --dbname "$URL" --verbose "${ARQUIVOS[@]}"
