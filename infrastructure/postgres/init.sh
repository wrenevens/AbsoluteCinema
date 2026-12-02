#!/usr/bin/env bash
# Runs once, on a fresh PostgreSQL data directory, before init.sql.
# psql cannot read process environment variables itself, so pass them as
# psql variables. init.sql uses :'name' (literal) and :"name" (identifier).
set -euo pipefail

: "${POSTGRES_USER:?POSTGRES_USER is set by the postgres image}"
: "${POSTGRES_DB:?POSTGRES_DB is set by the postgres image}"
: "${CORE_DB_NAME:?CORE_DB_NAME must be set}"
: "${CORE_DB_USER:?CORE_DB_USER must be set}"
: "${CORE_DB_PASSWORD:?CORE_DB_PASSWORD must be set}"
: "${PAYMENT_DB_NAME:?PAYMENT_DB_NAME must be set}"
: "${PAYMENT_DB_USER:?PAYMENT_DB_USER must be set}"
: "${PAYMENT_DB_PASSWORD:?PAYMENT_DB_PASSWORD must be set}"

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  -v core_db_name="$CORE_DB_NAME" \
  -v core_app_role="$CORE_DB_USER" \
  -v core_app_password="$CORE_DB_PASSWORD" \
  -v payment_db_name="$PAYMENT_DB_NAME" \
  -v payment_app_role="$PAYMENT_DB_USER" \
  -v payment_app_password="$PAYMENT_DB_PASSWORD" \
  -f /docker-entrypoint-initdb.d/02-init.sql
