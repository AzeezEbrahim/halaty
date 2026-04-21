#!/bin/bash
# =====================================================================
# Setup admin account with unlimited limits
#
# Prerequisites: admin@halaty.com must already exist (sign up first)
# Usage: bash supabase/scripts/setup-admin.sh
# =====================================================================

set -e

ADMIN_EMAIL="${ADMIN_EMAIL:-}"

if [ -z "$ADMIN_EMAIL" ]; then
  echo "Usage: ADMIN_EMAIL=you@email.com bash supabase/scripts/setup-admin.sh"
  exit 1
fi
DB_CONTAINER="${DB_CONTAINER:-supabase_db_halaty}"

echo "Setting up admin account: $ADMIN_EMAIL"

# Check if user exists
USER_EXISTS=$(docker exec "$DB_CONTAINER" psql -U postgres -d postgres -t -c \
  "SELECT COUNT(*) FROM public.users WHERE email = '$ADMIN_EMAIL';" 2>/dev/null | tr -d ' ')

if [ "$USER_EXISTS" = "0" ] || [ -z "$USER_EXISTS" ]; then
  echo "ERROR: User $ADMIN_EMAIL not found."
  echo "Please sign up first at /signup, then run this script."
  exit 1
fi

echo "Found user. Upgrading to family tier with unlimited limits..."

docker exec "$DB_CONTAINER" psql -U postgres -d postgres -c "
UPDATE public.subscriptions SET
  tier = 'family',
  status = 'active',
  max_profiles = 999999,
  max_storage_bytes = 999999999999999,
  max_documents = 999999,
  max_dicom_studies = 999999,
  max_ocr_pages_monthly = 999999,
  max_voice_note_duration_seconds = 999999,
  max_case_study_records = 999999,
  max_voice_notes = 999999,
  max_medications = 999999,
  max_case_studies = 999999,
  max_shares = 999999
WHERE user_id = (SELECT id FROM public.users WHERE email = '$ADMIN_EMAIL');

UPDATE public.ai_credits SET
  credits_remaining = 999999,
  credits_monthly_allocation = 999999
WHERE user_id = (SELECT id FROM public.users WHERE email = '$ADMIN_EMAIL');
"

echo ""
echo "Done! Admin account $ADMIN_EMAIL now has:"
echo "  - Family tier"
echo "  - 999999 AI credits"
echo "  - Unlimited everything"
