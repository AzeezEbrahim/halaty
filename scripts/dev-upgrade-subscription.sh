#!/bin/bash

# Upgrade test user to family plan for development
# Usage: ./scripts/dev-upgrade-subscription.sh [email] [tier]
#
# Examples:
#   ./scripts/dev-upgrade-subscription.sh                   # Default: admin@halaty.com -> family
#   ./scripts/dev-upgrade-subscription.sh user@example.com  # Upgrade to family
#   ./scripts/dev-upgrade-subscription.sh user@example.com professional
#   ./scripts/dev-upgrade-subscription.sh user@example.com free  # Downgrade to free

EMAIL="${1:-admin@halaty.com}"
TIER="${2:-family}"

# Tier configuration
case "$TIER" in
  "free")
    MAX_PROFILES=1
    MAX_RECORDS=50
    MAX_STORAGE_BYTES=1073741824  # 1 GB
    MAX_CASE_STUDIES=3
    MAX_SHARES=5
    ;;
  "professional")
    MAX_PROFILES=3
    MAX_RECORDS=200
    MAX_STORAGE_BYTES=10737418240  # 10 GB
    MAX_CASE_STUDIES=20
    MAX_SHARES=20
    ;;
  "family")
    MAX_PROFILES=6
    MAX_RECORDS=500
    MAX_STORAGE_BYTES=53687091200  # 50 GB
    MAX_CASE_STUDIES=50
    MAX_SHARES=50
    ;;
  *)
    echo "Error: Invalid tier '$TIER'. Use: free, professional, or family"
    exit 1
    ;;
esac

echo "Upgrading subscription for: $EMAIL to $TIER plan"
echo "  - Max profiles: $MAX_PROFILES"
echo "  - Max records: $MAX_RECORDS"
echo "  - Max case studies: $MAX_CASE_STUDIES"
echo "  - Max shares: $MAX_SHARES"
echo ""

# Use the local Supabase database connection
RESULT=$(PGPASSWORD=postgres psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -t -A -c "
-- First, check if user exists
SELECT id FROM public.users WHERE email = '$EMAIL';
")

if [ -z "$RESULT" ]; then
  echo "Error: User '$EMAIL' not found in database."
  echo "Make sure you have signed up with this email first."
  exit 1
fi

USER_ID="$RESULT"
echo "Found user: $USER_ID"

# Upsert subscription (INSERT or UPDATE if exists)
PGPASSWORD=postgres psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -c "
INSERT INTO public.subscriptions (
  user_id,
  tier,
  status,
  max_profiles,
  max_records,
  max_storage_bytes,
  max_case_studies,
  max_shares,
  current_period_start,
  current_period_end
)
VALUES (
  '$USER_ID',
  '$TIER',
  'active',
  $MAX_PROFILES,
  $MAX_RECORDS,
  $MAX_STORAGE_BYTES,
  $MAX_CASE_STUDIES,
  $MAX_SHARES,
  NOW(),
  NOW() + INTERVAL '30 days'
)
ON CONFLICT (user_id)
DO UPDATE SET
  tier = EXCLUDED.tier,
  status = EXCLUDED.status,
  max_profiles = EXCLUDED.max_profiles,
  max_records = EXCLUDED.max_records,
  max_storage_bytes = EXCLUDED.max_storage_bytes,
  max_case_studies = EXCLUDED.max_case_studies,
  max_shares = EXCLUDED.max_shares,
  current_period_start = NOW(),
  current_period_end = NOW() + INTERVAL '30 days',
  updated_at = NOW();
"

if [ $? -eq 0 ]; then
  echo ""
  echo "Done! $EMAIL upgraded to $TIER plan"

  # Show current subscription
  echo ""
  echo "Current subscription:"
  PGPASSWORD=postgres psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -c "
  SELECT tier, status, max_profiles, max_records, max_case_studies, max_shares
  FROM public.subscriptions
  WHERE user_id = '$USER_ID';
  "
else
  echo "Failed. Make sure Supabase is running (pnpm db:start)"
  exit 1
fi
