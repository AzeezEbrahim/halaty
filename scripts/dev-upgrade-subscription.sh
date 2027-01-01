#!/bin/bash

# Upgrade a user's subscription tier — works for BOTH local Supabase and prod
# Supabase Cloud. Uses admin_upgrade_subscription_tier() which internally calls
# get_tier_limits() so the same RPC + same limits row is the single source of
# truth in either environment.
#
# Usage:
#   # Local (default — connects to Supabase CLI Postgres on 127.0.0.1:54322):
#   ./scripts/dev-upgrade-subscription.sh [email] [tier]
#
#   # Prod / any remote — pass DATABASE_URL (session pooler URL recommended):
#   DATABASE_URL='postgresql://postgres.<ref>:<pwd>@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres' \
#     ./scripts/dev-upgrade-subscription.sh admin@halaty.org family
#
# Examples:
#   ./scripts/dev-upgrade-subscription.sh                   # Default: admin@halaty.org -> family (local)
#   ./scripts/dev-upgrade-subscription.sh user@example.com  # Upgrade to family (local)
#   ./scripts/dev-upgrade-subscription.sh user@example.com basic
#   ./scripts/dev-upgrade-subscription.sh user@example.com free  # Downgrade to free
#
# Prereq: the user must already exist in auth.users. Locally that's done by
# signing up via the form. On prod, use Supabase Cloud Dashboard → Auth →
# Users → Add user (with Auto Confirm User ON) — the signup form blocks
# emails listed in ADMIN_EMAILS.

set -euo pipefail

EMAIL="${1:-admin@halaty.org}"
TIER="${2:-family}"

# Validate tier
case "$TIER" in
  free|basic|family) ;;
  *)
    echo "Error: invalid tier '$TIER'. Use: free, basic, or family"
    exit 1
    ;;
esac

# Pick the connection: $DATABASE_URL if provided, else local Supabase defaults
if [ -n "${DATABASE_URL:-}" ]; then
  PSQL=(psql "$DATABASE_URL")
  TARGET="remote (DATABASE_URL)"
else
  export PGPASSWORD=postgres
  PSQL=(psql -h 127.0.0.1 -p 54322 -U postgres -d postgres)
  TARGET="local Supabase (127.0.0.1:54322)"
fi

echo "Target: $TARGET"
echo "Upgrading subscription for: $EMAIL → $TIER"
echo ""

# Look up the user id
USER_ID=$("${PSQL[@]}" -t -A -c "SELECT id FROM public.users WHERE email = '$EMAIL';")

if [ -z "$USER_ID" ]; then
  echo "Error: user '$EMAIL' not found in public.users."
  if [ -z "${DATABASE_URL:-}" ]; then
    echo "Local: sign up via the form first (pnpm dev → /signup)."
  else
    echo "Remote: create the user in Supabase Cloud Dashboard → Auth → Users → Add user (Auto Confirm ON)."
  fi
  exit 1
fi

echo "Found user: $USER_ID"

# Run the RPC (same one local + prod schemas define)
"${PSQL[@]}" -c "SELECT admin_upgrade_subscription_tier((SELECT id FROM public.subscriptions WHERE user_id = '$USER_ID'), '$TIER');"

echo ""
echo "Done. Current subscription:"
"${PSQL[@]}" -c "
SELECT tier, status, max_profiles, max_documents, max_dicom_studies, max_voice_notes, max_medications, max_case_studies, max_shares
FROM public.subscriptions
WHERE user_id = '$USER_ID';
"
