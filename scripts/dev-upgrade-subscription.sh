#!/bin/bash

# Upgrade test user to family plan for development
# Usage: ./scripts/dev-upgrade-subscription.sh [email]

EMAIL="${1:-admin@halaty.com}"

echo "Upgrading subscription for: $EMAIL"

# Use the local Supabase database connection
PGPASSWORD=postgres psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -c "
UPDATE public.subscriptions s
SET
  tier = 'family',
  status = 'active',
  max_profiles = 6,
  max_records = 500,
  max_storage_bytes = 53687091200,
  max_case_studies = 50,
  max_shares = 50
FROM public.users u
WHERE s.user_id = u.id AND u.email = '$EMAIL';
"

if [ $? -eq 0 ]; then
  echo "Done! $EMAIL upgraded to family plan (6 profiles)"
else
  echo "Failed. Make sure Supabase is running (pnpm db:start)"
fi
