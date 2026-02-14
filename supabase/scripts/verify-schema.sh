#!/bin/bash
# =============================================================================
# verify-schema.sh
# Compares the current schema (from new migrations) against the old migrations
# stored in git. Outputs a diff — any unexpected differences need investigation.
#
# Usage: bash supabase/scripts/verify-schema.sh [git-ref]
#   git-ref: commit/branch with old migrations (default: origin/main)
# =============================================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$(dirname "$SCRIPT_DIR")")"
VERIFY_DIR="/tmp/halaty-schema-verify-$(date +%s)"
GIT_REF="${1:-90c2e36}"  # Default to last commit before refactor

mkdir -p "$VERIFY_DIR/old-migrations"

echo "1/6  Extracting old migrations from $GIT_REF..."
git -C "$PROJECT_DIR" show "$GIT_REF:supabase/migrations/" 2>/dev/null | grep ".sql" | while read f; do
  git -C "$PROJECT_DIR" show "$GIT_REF:supabase/migrations/$f" > "$VERIFY_DIR/old-migrations/$f" 2>/dev/null
done

echo "2/6  Backing up current migrations..."
cp -r "$PROJECT_DIR/supabase/migrations" "$VERIFY_DIR/new-migrations-backup"

echo "3/6  Applying old migrations and dumping schema..."
rm -f "$PROJECT_DIR/supabase/migrations/"*.sql
cp "$VERIFY_DIR/old-migrations/"*.sql "$PROJECT_DIR/supabase/migrations/"
supabase db reset --workdir "$PROJECT_DIR" >/dev/null 2>&1

docker exec supabase_db_halaty pg_dump -U postgres -d postgres \
  --schema-only --no-owner --no-privileges --schema=public \
  2>/dev/null > "$VERIFY_DIR/old_schema.sql"

docker exec supabase_db_halaty psql -U postgres -d postgres -t -A \
  -c "SELECT name, public, file_size_limit, allowed_mime_types FROM storage.buckets ORDER BY name;" \
  2>/dev/null > "$VERIFY_DIR/old_storage.txt"

docker exec supabase_db_halaty psql -U postgres -d postgres -t -A \
  -c "SELECT policyname, tablename, cmd FROM pg_policies WHERE schemaname = 'storage' ORDER BY tablename, policyname;" \
  2>/dev/null > "$VERIFY_DIR/old_storage_policies.txt"

echo "4/6  Restoring new migrations and dumping schema..."
rm -f "$PROJECT_DIR/supabase/migrations/"*.sql
cp "$VERIFY_DIR/new-migrations-backup/"*.sql "$PROJECT_DIR/supabase/migrations/"
supabase db reset --workdir "$PROJECT_DIR" >/dev/null 2>&1

docker exec supabase_db_halaty pg_dump -U postgres -d postgres \
  --schema-only --no-owner --no-privileges --schema=public \
  2>/dev/null > "$VERIFY_DIR/new_schema.sql"

docker exec supabase_db_halaty psql -U postgres -d postgres -t -A \
  -c "SELECT name, public, file_size_limit, allowed_mime_types FROM storage.buckets ORDER BY name;" \
  2>/dev/null > "$VERIFY_DIR/new_storage.txt"

docker exec supabase_db_halaty psql -U postgres -d postgres -t -A \
  -c "SELECT policyname, tablename, cmd FROM pg_policies WHERE schemaname = 'storage' ORDER BY tablename, policyname;" \
  2>/dev/null > "$VERIFY_DIR/new_storage_policies.txt"

echo "5/6  Comparing..."
echo ""
echo "========================================="
echo "  PUBLIC SCHEMA DIFF"
echo "========================================="
# Filter out restrict/unrestrict tokens (random per dump)
diff <(grep -v '\\restrict\|\\unrestrict' "$VERIFY_DIR/old_schema.sql") \
     <(grep -v '\\restrict\|\\unrestrict' "$VERIFY_DIR/new_schema.sql") \
  || true

echo ""
echo "========================================="
echo "  STORAGE BUCKETS DIFF"
echo "========================================="
diff "$VERIFY_DIR/old_storage.txt" "$VERIFY_DIR/new_storage.txt" || true

echo ""
echo "========================================="
echo "  STORAGE POLICIES DIFF"
echo "========================================="
diff "$VERIFY_DIR/old_storage_policies.txt" "$VERIFY_DIR/new_storage_policies.txt" || true

echo ""
echo "6/6  Cleanup..."
rm -rf "$VERIFY_DIR"

echo ""
echo "Done. Any diffs above are differences between old and new migrations."
echo "Expected diffs: gender enum (prefer_not_to_say removed), handle_new_user (expanded columns)."
