#!/bin/bash
# =============================================================================
# build-migrations.sh
# Generates flat migration files from organized schema folders.
# Source: supabase/schemas/{core,supabase}/*.sql → supabase/migrations/*.sql
#
# Usage: bash supabase/scripts/build-migrations.sh
# =============================================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SUPABASE_DIR="$(dirname "$SCRIPT_DIR")"
SCHEMAS_DIR="$SUPABASE_DIR/schemas"
MIGRATIONS_DIR="$SUPABASE_DIR/migrations"
TIMESTAMP="20260215"

# Clear existing generated migrations
rm -f "$MIGRATIONS_DIR"/*.sql

# Process all numbered schema files in order (core first, then supabase)
for f in "$SCHEMAS_DIR"/core/*.sql "$SCHEMAS_DIR"/supabase/*.sql; do
  [ -f "$f" ] || continue
  filename=$(basename "$f")
  num=$(echo "$filename" | grep -o '^[0-9]*')
  rest=$(echo "$filename" | sed 's/^[0-9]*_//')
  dir=$(basename "$(dirname "$f")")
  tag=$([[ "$dir" == "core" ]] && echo "core" || echo "supa")

  dest="${TIMESTAMP}0000${num}_${tag}_${rest}"
  cp "$f" "$MIGRATIONS_DIR/$dest"
done

echo "Generated $(ls "$MIGRATIONS_DIR"/*.sql 2>/dev/null | wc -l | tr -d ' ') migration files in $MIGRATIONS_DIR/"
