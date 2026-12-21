#!/usr/bin/env bash
# Starts/stops a DISPOSABLE local Postgres already with pgTAP, the Supabase shim and the migrations applied.
#
#   scripts/pg-temp.sh start   → prints two lines: DIRECTORY=<temp dir> and DATABASE_URL_TESTE=<dape_test database url>
#   scripts/pg-temp.sh stop <dir>
#
# Used by db-test.sh (pgTAP) and by the apps/web integration tests (globalSetup). Runs as root (uses runuser).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DB_NAME="dape_test"

bin_pg() { ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1; }

porta_livre() { python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])'; }

iniciar() {
  local BIN_PG VERSAO DIR PORTA
  BIN_PG="$(bin_pg)"
  [[ -n "$BIN_PG" ]] || { echo "Postgres not found (install postgresql)." >&2; exit 2; }
  VERSAO="$(basename "$(dirname "$BIN_PG")")"
  if [[ ! -f "/usr/share/postgresql/$VERSAO/extension/pgtap.control" && "${PGTAP_INSTALAR:-1}" == "1" ]]; then
    apt-get install -y "postgresql-$VERSAO-pgtap" libtap-parser-sourcehandler-pgtap-perl >&2
  fi
  DIR="$(mktemp -d)"
  chown postgres:postgres "$DIR"
  PORTA="$(porta_livre)"
  runuser -u postgres -- "$BIN_PG/initdb" -D "$DIR/data" -A trust -U postgres >&2
  runuser -u postgres -- "$BIN_PG/pg_ctl" -D "$DIR/data" -w -l "$DIR/log.txt" \
    -o "-p $PORTA -k $DIR -c listen_addresses=127.0.0.1 -c fsync=off -c max_connections=100" start >&2
  local ADMIN="postgresql://postgres@127.0.0.1:$PORTA/postgres"
  local TARGET="postgresql://postgres@127.0.0.1:$PORTA/$DB_NAME"
  psql "$ADMIN" -v ON_ERROR_STOP=1 -q -c "create database $DB_NAME" >&2
  psql "$TARGET" -v ON_ERROR_STOP=1 -q -c "create extension if not exists pgtap" >&2
  psql "$TARGET" -v ON_ERROR_STOP=1 -q -f "$ROOT_DIR/supabase/tests/shim/auth-shim.sql" >&2
  local m
  for m in $(ls "$ROOT_DIR"/supabase/migrations/*.sql 2>/dev/null | sort); do
    echo "→ applying $m" >&2
    psql "$TARGET" -v ON_ERROR_STOP=1 -q -f "$m" >&2
  done
  echo "DIRECTORY=$DIR"
  echo "DATABASE_URL_TESTE=$TARGET"
}

parar() {
  local DIR="${1:?provide the directory}"
  local BIN_PG
  BIN_PG="$(bin_pg)"
  runuser -u postgres -- "$BIN_PG/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$DIR"
}

case "${1:-}" in
  start) iniciar ;;
  stop) parar "${2:-}" ;;
  *) echo "usage: $0 start | stop <dir>" >&2; exit 2 ;;
esac
