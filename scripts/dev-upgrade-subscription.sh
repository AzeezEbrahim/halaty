#!/bin/bash

# Upgrade test user to a subscription tier for development
# Uses the get_tier_limits() RPC to get limits from the database (single source of truth).
#
# Usage: ./scripts/dev-upgrade-subscription.sh [email] [tier]
#
# Examples:
#   ./scripts/dev-upgrade-subscription.sh                   # Default: admin@halaty.com -> family
#   ./scripts/dev-upgrade-subscription.sh user@example.com  # Upgrade to family
#   ./scripts/dev-upgrade-subscription.sh user@example.com basic
#   ./scripts/dev-upgrade-subscription.sh user@example.com free  # Downgrade to free

EMAIL="${1:-admin@halaty.com}"
TIER="${2:-family}"

# Validate tier
case "$TIER" in
  "free"|"basic"|"family") ;;
  *)
    echo "Error: Invalid tier '$TIER'. Use: free, basic, or family"
    exit 1
    ;;
esac

echo "Upgrading subscription for: $EMAIL to $TIER plan"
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

# Use admin_upgrade_subscription_tier() to upgrade the subscription
# This function uses get_tier_limits() internally for the correct limits
PGPASSWORD=postgres psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -c "
SELECT admin_upgrade_subscription_tier('$USER_ID', '$TIER');
"

if [ $? -eq 0 ]; then
  echo ""
  echo "Done! $EMAIL upgraded to $TIER plan"

  # Show current subscription
  echo ""
  echo "Current subscription:"
  PGPASSWORD=postgres psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -c "
  SELECT tier, status, max_profiles, max_documents, max_dicom_studies, max_voice_notes, max_medications, max_case_studies, max_shares
  FROM public.subscriptions
  WHERE user_id = '$USER_ID';
  "
else
  echo "Failed. Make sure Supabase is running (pnpm db:start)"
  exit 1
fi
