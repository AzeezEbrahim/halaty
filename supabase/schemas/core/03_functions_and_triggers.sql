-- =============================================================================
-- 03_functions_and_triggers.sql — Core PostgreSQL functions and triggers
-- Source of truth: supabase/schemas/core/
-- =============================================================================

-- =============================================================================
-- UTILITY FUNCTIONS
-- =============================================================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.update_updated_at_column() IS 'Trigger function to auto-update updated_at column';

CREATE OR REPLACE FUNCTION public.generate_share_token(length integer DEFAULT 32)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
    chars TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    result TEXT := '';
    i INTEGER;
BEGIN
    FOR i IN 1..length LOOP
        result := result || substr(chars, floor(random() * length(chars))::integer + 1, 1);
    END LOOP;
    RETURN result;
END;
$$;
COMMENT ON FUNCTION public.generate_share_token(integer) IS 'Generate URL-safe random token for sharing';

CREATE OR REPLACE FUNCTION public.generate_short_code(length integer DEFAULT 6)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
    -- Exclude confusing characters: 0/O, 1/I/l
    chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    result TEXT := '';
    i INTEGER;
BEGIN
    FOR i IN 1..length LOOP
        result := result || substr(chars, floor(random() * length(chars))::integer + 1, 1);
    END LOOP;
    RETURN result;
END;
$$;
COMMENT ON FUNCTION public.generate_short_code(integer) IS 'Generate short code for manual share entry (excludes confusing chars)';

-- =============================================================================
-- TIER LIMITS (source of truth for subscription limits)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_tier_limits(tier_name public.subscription_tier)
RETURNS TABLE(
    max_profiles integer,
    max_storage_bytes bigint,
    max_case_studies integer,
    max_shares integer,
    ai_credits_monthly integer,
    max_documents integer,
    max_dicom_studies integer,
    max_ocr_pages_monthly integer,
    max_voice_note_duration_seconds integer,
    max_case_study_records integer,
    max_voice_notes integer,
    max_medications integer
)
LANGUAGE plpgsql IMMUTABLE
AS $$
BEGIN
    RETURN QUERY
    SELECT
        -- max_profiles
        CASE tier_name
            WHEN 'free' THEN 1
            WHEN 'basic' THEN 1
            WHEN 'family' THEN 5
        END,
        -- max_storage_bytes
        CASE tier_name
            WHEN 'free' THEN 2147483648::BIGINT       -- 2 GB
            WHEN 'basic' THEN 53687091200::BIGINT      -- 50 GB
            WHEN 'family' THEN 214748364800::BIGINT    -- 200 GB
        END,
        -- max_case_studies
        CASE tier_name
            WHEN 'free' THEN 1
            WHEN 'basic' THEN 20
            WHEN 'family' THEN 100
        END,
        -- max_shares
        CASE tier_name
            WHEN 'free' THEN 1
            WHEN 'basic' THEN 50
            WHEN 'family' THEN 200
        END,
        -- ai_credits_monthly
        -- Extraction = 3 credits, Chat = 1 credit
        -- Free: ~6 docs + some chats, Basic: ~80 docs + 60 chats, Family: ~250 docs + 250 chats
        CASE tier_name
            WHEN 'free' THEN 20
            WHEN 'basic' THEN 300
            WHEN 'family' THEN 1000
        END,
        -- max_documents
        CASE tier_name
            WHEN 'free' THEN 50
            WHEN 'basic' THEN 500
            WHEN 'family' THEN 5000
        END,
        -- max_dicom_studies
        CASE tier_name
            WHEN 'free' THEN 5
            WHEN 'basic' THEN 50
            WHEN 'family' THEN 200
        END,
        -- max_ocr_pages_monthly
        CASE tier_name
            WHEN 'free' THEN 20
            WHEN 'basic' THEN 500
            WHEN 'family' THEN 2000
        END,
        -- max_voice_note_duration_seconds (per-recording limit)
        CASE tier_name
            WHEN 'free' THEN 300      -- 5 min
            WHEN 'basic' THEN 1800    -- 30 min
            WHEN 'family' THEN 3600   -- 60 min
        END,
        -- max_case_study_records
        CASE tier_name
            WHEN 'free' THEN 5
            WHEN 'basic' THEN 50
            WHEN 'family' THEN 150
        END,
        -- max_voice_notes
        CASE tier_name
            WHEN 'free' THEN 10
            WHEN 'basic' THEN 100
            WHEN 'family' THEN 500
        END,
        -- max_medications
        CASE tier_name
            WHEN 'free' THEN 50
            WHEN 'basic' THEN 500
            WHEN 'family' THEN 2000
        END;
END;
$$;
COMMENT ON FUNCTION public.get_tier_limits(public.subscription_tier) IS 'Return default resource limits for a subscription tier';

-- =============================================================================
-- ADMIN FUNCTIONS
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_upgrade_subscription_tier(
    p_subscription_id uuid,
    p_new_tier public.subscription_tier
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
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
    max_storage_bytes = tier_limits.max_storage_bytes,
    max_case_studies = tier_limits.max_case_studies,
    max_shares = tier_limits.max_shares,
    max_documents = tier_limits.max_documents,
    max_dicom_studies = tier_limits.max_dicom_studies,
    max_ocr_pages_monthly = tier_limits.max_ocr_pages_monthly,
    max_voice_note_duration_seconds = tier_limits.max_voice_note_duration_seconds,
    max_case_study_records = tier_limits.max_case_study_records,
    max_voice_notes = tier_limits.max_voice_notes,
    max_medications = tier_limits.max_medications,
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
COMMENT ON FUNCTION public.admin_upgrade_subscription_tier(uuid, public.subscription_tier) IS 'Admin-only: upgrade subscription tier with atomic limit + credits update + audit';

-- =============================================================================
-- CLEANUP FUNCTIONS
-- =============================================================================

CREATE OR REPLACE FUNCTION public.cleanup_expired_2fa_codes()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.email_2fa_codes
  WHERE expires_at < now() - INTERVAL '1 hour'
     OR (used = TRUE AND created_at < now() - INTERVAL '1 hour');
END;
$$;

-- =============================================================================
-- UPDATED_AT TRIGGERS
-- =============================================================================

CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_documents_updated_at
    BEFORE UPDATE ON public.documents
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_imaging_studies_updated_at
    BEFORE UPDATE ON public.imaging_studies
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_lab_results_updated_at
    BEFORE UPDATE ON public.lab_results
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_medications_updated_at
    BEFORE UPDATE ON public.medications
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_case_studies_updated_at
    BEFORE UPDATE ON public.case_studies
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_shares_updated_at
    BEFORE UPDATE ON public.shares
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_subscriptions_updated_at
    BEFORE UPDATE ON public.subscriptions
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_ai_credits_updated_at
    BEFORE UPDATE ON public.ai_credits
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_storage_usage_updated_at
    BEFORE UPDATE ON public.storage_usage
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_vital_signs_updated_at
    BEFORE UPDATE ON public.vital_signs
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER set_voice_notes_updated_at
    BEFORE UPDATE ON public.voice_notes
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
