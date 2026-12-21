#!/usr/bin/env bash
# Runs the database tests (pgTAP) against a Postgres with the Supabase shim and the migrations applied.
#
# Usage: scripts/db-test.sh [test .sql files...]   (default: supabase/tests/*.sql, except the shim)
#
# Without DATABASE_URL_TEST, starts a disposable local Postgres (scripts/pg-temp.sh).
# With DATABASE_URL_TEST (postgresql://user:password@host:port/any, superuser), recreates the `dape_test` database
# on the given server and runs on it.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
DATABASE="dape_test"
DIR_TEMP=""

limpar() { [[ -z "$DIR_TEMP" ]] || "$ROOT/scripts/pg-temp.sh" stop "$DIR_TEMP"; }
trap limpar EXIT

if [[ -z "${DATABASE_URL_TEST:-}" ]]; then
  OUTPUT="$("$ROOT/scripts/pg-temp.sh" start)"
  DIR_TEMP="$(sed -n 's/^DIRECTORY=//p' <<<"$OUTPUT")"
  URL="$(sed -n 's/^DATABASE_URL_TEST=//p' <<<"$OUTPUT")"
else
  # External server: extracts host/port/user/password for the clients (psql and pg_prove) through PG* variables.
  eval "$(python3 - "$DATABASE_URL_TEST" <<'PY'
import sys, urllib.parse as u, shlex
r = u.urlparse(sys.argv[1])
q = dict(u.parse_qsl(r.query))
pares = {"PGHOST": q.get("host", r.hostname or ""), "PGPORT": str(r.port or 5432),
         "PGUSER": u.unquote(r.username or ""), "PGPASSWORD": u.unquote(r.password or "")}
for k, v in pares.items():
    if v: print(f"export {k}={shlex.quote(v)}")
PY
)"
  psql -d postgres -v ON_ERROR_STOP=1 -q -c "drop database if exists $DATABASE with (force)" -c "create database $DATABASE"
  psql -d "$DATABASE" -v ON_ERROR_STOP=1 -q -c "create extension if not exists pgtap"
  psql -d "$DATABASE" -v ON_ERROR_STOP=1 -q -f supabase/tests/shim/auth-shim.sql
  for migration in $(ls supabase/migrations/*.sql 2>/dev/null | sort); do
    echo "→ applying $migration"
    psql -d "$DATABASE" -v ON_ERROR_STOP=1 -q -f "$migration"
  done
  URL="postgresql://${PGUSER:-postgres}@${PGHOST:-localhost}:${PGPORT:-5432}/$DATABASE"
fi

if [[ $# -gt 0 ]]; then FILES=("$@"); else mapfile -t FILES < <(ls supabase/tests/*.sql | sort); fi
pg_prove --dbname "$URL" --verbose "${FILES[@]}"
