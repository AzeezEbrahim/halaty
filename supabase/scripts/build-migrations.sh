#!/bin/bash
# =============================================================================
# build-migrations.sh
# Generates flat migration files from organized schema folders.
# Source: supabase/schemas/{core,supabase}/*.sql → supabase/migrations/*.sql
#
# Usage: bash supabase/scripts/build-migrations.sh
#
# NOTE: For local development, you don't need this script — config.toml's
# schema_paths handles loading schemas directly via `supabase db reset`.
# This script is for generating migration files for production deployment.
# =============================================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SUPABASE_DIR="$(dirname "$SCRIPT_DIR")"
SCHEMAS_DIR="$SUPABASE_DIR/schemas"
MIGRATIONS_DIR="$SUPABASE_DIR/migrations"
TIMESTAMP="20260225"

# Clear existing generated migrations (preserve README.md)
find "$MIGRATIONS_DIR" -name '*.sql' -delete 2>/dev/null || true

# Counter for sequential ordering
SEQ=1

# Process all numbered schema files in order (core first, then supabase)
for f in "$SCHEMAS_DIR"/core/*.sql "$SCHEMAS_DIR"/supabase/*.sql; do
  [ -f "$f" ] || continue
  filename=$(basename "$f")
  num=$(echo "$filename" | grep -o '^[0-9]*')
  rest=$(echo "$filename" | sed 's/^[0-9]*_//')
  dir=$(basename "$(dirname "$f")")
  tag=$([[ "$dir" == "core" ]] && echo "core" || echo "supa")

  # Zero-pad sequence number to 6 digits for proper ordering
  padded=$(printf "%06d" $SEQ)
  dest="${TIMESTAMP}${padded}_${tag}_${rest}"
  cp "$f" "$MIGRATIONS_DIR/$dest"
  SEQ=$((SEQ + 1))
done

echo "Generated $(find "$MIGRATIONS_DIR" -name '*.sql' 2>/dev/null | wc -l | tr -d ' ') migration files in $MIGRATIONS_DIR/"
