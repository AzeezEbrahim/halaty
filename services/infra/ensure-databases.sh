#!/usr/bin/env bash
# Ensure LiteLLM and Prefect databases exist in the PostgreSQL instance.
# Called automatically by `pnpm db:reset` and can be run manually.
# Safe to run multiple times — skips if databases already exist.
#
# Works with both local Supabase and cloud PostgreSQL.
# Tries `psql` first, falls back to docker exec into supabase db container.

set -euo pipefail

PGHOST="${PGHOST:-127.0.0.1}"
PGPORT="${PGPORT:-54322}"
PGUSER="${PGUSER:-postgres}"
PGPASSWORD="${PGPASSWORD:-postgres}"

run_sql() {
  if command -v psql &>/dev/null; then
    PGPASSWORD="$PGPASSWORD" psql -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -tAc "$1" "${2:-postgres}" 2>/dev/null
  else
    # Find the running supabase db container dynamically
    local container
    container=$(docker ps --filter "label=com.supabase.cli.project" --filter "ancestor=supabase/postgres" --format "{{.Names}}" 2>/dev/null | head -1)
    if [ -z "$container" ]; then
      container=$(docker ps --filter "name=supabase_db" --format "{{.Names}}" 2>/dev/null | head -1)
    fi
    if [ -z "$container" ]; then
      echo "Error: No psql and no running Supabase DB container found" >&2
      exit 1
    fi
    docker exec "$container" psql -U "$PGUSER" -tAc "$1" "${2:-postgres}" 2>/dev/null
  fi
}

for DB in litellm prefect; do
  EXISTS=$(run_sql "SELECT 1 FROM pg_database WHERE datname='$DB'" || true)
  if [ "$EXISTS" = "1" ]; then
    echo "Database '$DB' already exists"
  else
    run_sql "CREATE DATABASE $DB;" postgres
    echo "Created database '$DB'"
  fi
done
