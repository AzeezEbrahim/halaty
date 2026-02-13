-- Migration: 20260210000002_admin_functions.sql
-- Purpose: Admin-only RPC functions for the admin dashboard
-- Layer: Core (Portable PostgreSQL)

-- Admin function to upgrade subscription tier atomically
-- Updates subscription limits + AI credits allocation + writes audit log
CREATE OR REPLACE FUNCTION admin_upgrade_subscription_tier(
  p_subscription_id UUID,
  p_new_tier subscription_tier
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tier_limits RECORD;
  old_tier subscription_tier;
  v_user_id UUID;
BEGIN
  -- Get current tier for audit
  SELECT tier, user_id INTO old_tier, v_user_id
  FROM subscriptions WHERE id = p_subscription_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription not found: %', p_subscription_id;
  END IF;

  -- Get limits from source of truth
  SELECT * INTO tier_limits FROM get_tier_limits(p_new_tier);

  -- Update subscription
  UPDATE subscriptions SET
    tier = p_new_tier,
    max_profiles = tier_limits.max_profiles,
    max_records = tier_limits.max_records,
    max_storage_bytes = tier_limits.max_storage_bytes,
    max_case_studies = tier_limits.max_case_studies,
    max_shares = tier_limits.max_shares,
    updated_at = now()
  WHERE id = p_subscription_id;

  -- Update AI credits monthly allocation
  UPDATE ai_credits SET
    credits_monthly_allocation = tier_limits.ai_credits_monthly,
    updated_at = now()
  WHERE user_id = v_user_id;

  -- Audit log
  INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_values, new_values)
  VALUES (
    NULL, 'update', 'subscriptions', p_subscription_id,
    jsonb_build_object('tier', old_tier::text),
    jsonb_build_object('tier', p_new_tier::text, 'source', 'admin_panel')
  );
END;
$$;

-- Restrict execution: revoke from public, grant only to postgres (admin direct connection)
REVOKE ALL ON FUNCTION admin_upgrade_subscription_tier(UUID, subscription_tier) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_upgrade_subscription_tier(UUID, subscription_tier) TO postgres;

COMMENT ON FUNCTION admin_upgrade_subscription_tier IS 'Admin-only: upgrade subscription tier with atomic limit + credits update + audit';
