#!/usr/bin/env bash
# Sobe/derruba um Postgres local DESCARTÁVEL já com pgTAP, shim do Supabase e as migrations aplicadas.
#
#   scripts/pg-temp.sh start   → imprime duas linhas: DIRETORIO=<dir temporário> e DATABASE_URL_TESTE=<url do banco dape_teste>
#   scripts/pg-temp.sh stop <dir>
#
# Usado por db-test.sh (pgTAP) e pelos testes de integração do apps/web (globalSetup). Roda como root (usa runuser).
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BANCO="dape_teste"

bin_pg() { ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1; }

porta_livre() { python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])'; }

iniciar() {
  local BIN_PG VERSAO DIR PORTA
  BIN_PG="$(bin_pg)"
  [[ -n "$BIN_PG" ]] || { echo "Postgres não encontrado (instale postgresql)." >&2; exit 2; }
  VERSAO="$(basename "$(dirname "$BIN_PG")")"
  if [[ ! -f "/usr/share/postgresql/$VERSAO/extension/pgtap.control" && "${PGTAP_INSTALAR:-1}" == "1" ]]; then
    apt-get install -y "postgresql-$VERSAO-pgtap" libtap-parser-sourcehandler-pgtap-perl >&2
  fi
  DIR="$(mktemp -d)"
  chown postgres:postgres "$DIR"
  PORTA="$(porta_livre)"
  runuser -u postgres -- "$BIN_PG/initdb" -D "$DIR/dados" -A trust -U postgres >&2
  runuser -u postgres -- "$BIN_PG/pg_ctl" -D "$DIR/dados" -w -l "$DIR/log.txt" \
    -o "-p $PORTA -k $DIR -c listen_addresses=127.0.0.1 -c fsync=off -c max_connections=100" start >&2
  local ADMIN="postgresql://postgres@127.0.0.1:$PORTA/postgres"
  local ALVO="postgresql://postgres@127.0.0.1:$PORTA/$BANCO"
  psql "$ADMIN" -v ON_ERROR_STOP=1 -q -c "create database $BANCO" >&2
  psql "$ALVO" -v ON_ERROR_STOP=1 -q -c "create extension if not exists pgtap" >&2
  psql "$ALVO" -v ON_ERROR_STOP=1 -q -f "$RAIZ/supabase/tests/shim/auth-shim.sql" >&2
  local m
  for m in $(ls "$RAIZ"/supabase/migrations/*.sql 2>/dev/null | sort); do
    echo "→ aplicando $m" >&2
    psql "$ALVO" -v ON_ERROR_STOP=1 -q -f "$m" >&2
  done
  echo "DIRETORIO=$DIR"
  echo "DATABASE_URL_TESTE=$ALVO"
}

parar() {
  local DIR="${1:?informe o diretório}"
  local BIN_PG
  BIN_PG="$(bin_pg)"
  runuser -u postgres -- "$BIN_PG/pg_ctl" -D "$DIR/dados" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$DIR"
}

case "${1:-}" in
  start) iniciar ;;
  stop) parar "${2:-}" ;;
  *) echo "uso: $0 start | stop <dir>" >&2; exit 2 ;;
esac
