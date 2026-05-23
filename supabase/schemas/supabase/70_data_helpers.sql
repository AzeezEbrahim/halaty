-- ==========================================================================
-- FILE: 70_data_helpers.sql
-- SCHEMA: supabase
-- DESCRIPTION: Data helper functions that access storage.objects
--
-- FUNCTIONS: calculate_user_storage, update_user_storage_usage,
--            check_storage_limit, check_profile_limit, deduct_ai_credits
-- DEPENDS ON: core/17_subscriptions, core/18_storage_and_audit
--
-- NOTES:
--   - These functions access storage.objects and are Supabase-specific
--   - All are SECURITY DEFINER (run as owner)
-- ==========================================================================

CREATE OR REPLACE FUNCTION public.calculate_user_storage(user_uuid uuid)
RETURNS TABLE(bucket_name text, bytes_used bigint, file_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
    SELECT
        bucket_id AS bucket_name,
        COALESCE(SUM((metadata->>'size')::BIGINT), 0) AS bytes_used,
        COUNT(*) AS file_count
    FROM storage.objects
    WHERE (storage.foldername(name))[1] = (
        SELECT external_auth_id::text FROM users WHERE id = user_uuid
    )
    GROUP BY bucket_id
$$;
COMMENT ON FUNCTION public.calculate_user_storage(uuid) IS 'Calculate storage usage by bucket for a user (resolves external_auth_id for path matching)';

-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_user_storage_usage(user_uuid uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_documents_bytes BIGINT := 0;
    v_imaging_bytes BIGINT := 0;
    v_avatars_bytes BIGINT := 0;
    v_medications_bytes BIGINT := 0;
    v_thumbnails_bytes BIGINT := 0;
    v_documents_count INTEGER := 0;
    v_imaging_count INTEGER := 0;
BEGIN
    -- Calculate bytes per bucket
    SELECT
        COALESCE(SUM(CASE WHEN bucket_name = 'documents' THEN bytes_used END), 0),
        COALESCE(SUM(CASE WHEN bucket_name = 'imaging' THEN bytes_used END), 0),
        COALESCE(SUM(CASE WHEN bucket_name = 'avatars' THEN bytes_used END), 0),
        COALESCE(SUM(CASE WHEN bucket_name = 'medications' THEN bytes_used END), 0),
        COALESCE(SUM(CASE WHEN bucket_name = 'thumbnails' THEN bytes_used END), 0)
    INTO v_documents_bytes, v_imaging_bytes, v_avatars_bytes, v_medications_bytes, v_thumbnails_bytes
    FROM calculate_user_storage(user_uuid);

    -- Count documents and imaging studies from tables
    SELECT COUNT(*) INTO v_documents_count
    FROM documents d
    JOIN profiles p ON d.profile_id = p.id
    WHERE p.user_id = user_uuid;

    SELECT COUNT(*) INTO v_imaging_count
    FROM imaging_studies i
    JOIN profiles p ON i.profile_id = p.id
    WHERE p.user_id = user_uuid;

    -- Upsert storage_usage
    INSERT INTO storage_usage (
        user_id,
        documents_bytes,
        imaging_bytes,
        avatars_bytes,
        medications_bytes,
        thumbnails_bytes,
        documents_count,
        imaging_studies_count,
        updated_at
    )
    VALUES (
        user_uuid,
        v_documents_bytes,
        v_imaging_bytes,
        v_avatars_bytes,
        v_medications_bytes,
        v_thumbnails_bytes,
        v_documents_count,
        v_imaging_count,
        now()
    )
    ON CONFLICT (user_id) DO UPDATE SET
        documents_bytes = EXCLUDED.documents_bytes,
        imaging_bytes = EXCLUDED.imaging_bytes,
        avatars_bytes = EXCLUDED.avatars_bytes,
        medications_bytes = EXCLUDED.medications_bytes,
        thumbnails_bytes = EXCLUDED.thumbnails_bytes,
        documents_count = EXCLUDED.documents_count,
        imaging_studies_count = EXCLUDED.imaging_studies_count,
        updated_at = now();
END;
$$;
COMMENT ON FUNCTION public.update_user_storage_usage(uuid) IS 'Recalculate and update storage usage for a user';

-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.check_storage_limit(user_uuid uuid, additional_bytes bigint DEFAULT 0)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
    SELECT COALESCE(
        (SELECT (su.total_bytes + additional_bytes) <= s.max_storage_bytes
         FROM storage_usage su
         JOIN subscriptions s ON su.user_id = s.user_id
         WHERE su.user_id = user_uuid),
        FALSE
    )
$$;
COMMENT ON FUNCTION public.check_storage_limit(uuid, bigint) IS 'Check if user would exceed storage limit with additional bytes';

-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.check_profile_limit(user_uuid uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
    SELECT COALESCE(
        (SELECT (SELECT COUNT(*) FROM profiles WHERE user_id = user_uuid) < s.max_profiles
         FROM subscriptions s
         WHERE s.user_id = user_uuid),
        FALSE
    )
$$;
COMMENT ON FUNCTION public.check_profile_limit(uuid) IS 'Check if user can add another profile';

-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.deduct_ai_credits(
    user_uuid uuid,
    credits_amount integer,
    operation_type text,
    ref_type text DEFAULT NULL,
    ref_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_credit_id UUID;
    v_remaining INTEGER;
BEGIN
    -- Validate input
    IF credits_amount <= 0 THEN
        RAISE EXCEPTION 'credits_amount must be positive, got: %', credits_amount;
    END IF;

    -- Lock the exact row and capture its PK
    SELECT id, credits_remaining INTO v_credit_id, v_remaining
    FROM ai_credits
    WHERE user_id = user_uuid
    AND now() BETWEEN period_start AND period_end
    FOR UPDATE;

    IF v_credit_id IS NULL OR v_remaining IS NULL OR v_remaining < credits_amount THEN
        RETURN FALSE;
    END IF;

    -- Deduct credits using PK (avoids re-evaluating the period boundary)
    UPDATE ai_credits
    SET credits_remaining = credits_remaining - credits_amount,
        updated_at = now()
    WHERE id = v_credit_id;

    -- Log transaction
    INSERT INTO ai_credit_transactions (
        user_id,
        credits_used,
        operation,
        reference_type,
        reference_id
    ) VALUES (
        user_uuid,
        credits_amount,
        operation_type,
        ref_type,
        ref_id
    );

    RETURN TRUE;
END;
$$;
COMMENT ON FUNCTION public.deduct_ai_credits(uuid, integer, text, text, uuid) IS 'Deduct AI credits and log the transaction';

-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.refund_ai_credits(
    user_uuid uuid,
    credits_amount integer,
    operation_type text,
    ref_type text DEFAULT NULL,
    ref_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_credit_id UUID;
BEGIN
    -- Validate input
    IF credits_amount <= 0 THEN
        RAISE EXCEPTION 'credits_amount must be positive, got: %', credits_amount;
    END IF;

    -- Lock the exact row and capture its PK
    SELECT id INTO v_credit_id
    FROM ai_credits
    WHERE user_id = user_uuid
    AND now() BETWEEN period_start AND period_end
    FOR UPDATE;

    IF v_credit_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Refund credits using PK (avoids re-evaluating the period boundary)
    UPDATE ai_credits
    SET credits_remaining = LEAST(credits_remaining + credits_amount, credits_monthly_allocation),
        updated_at = now()
    WHERE id = v_credit_id;

    -- Log refund transaction
    INSERT INTO ai_credit_transactions (
        user_id,
        credits_used,
        operation,
        reference_type,
        reference_id
    ) VALUES (
        user_uuid,
        credits_amount,
        'refund_' || operation_type,
        ref_type,
        ref_id
    );

    RETURN TRUE;
END;
$$;
COMMENT ON FUNCTION public.refund_ai_credits(uuid, integer, text, text, uuid) IS 'Refund AI credits (capped at monthly allocation) and log the transaction';

-- ---------------------------------------------------------------------------
-- SECURITY TRIGGERS — Protect sensitive columns from non-service-role callers
-- ---------------------------------------------------------------------------

-- Conversations: protect share_token and shared_at
-- Users can update title, is_archived etc. but share_token/shared_at
-- can only be set by service_role (via share management actions)
CREATE OR REPLACE FUNCTION public.protect_conversation_share_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF (SELECT auth.role()) <> 'service_role' THEN
        NEW.share_token := OLD.share_token;
        NEW.shared_at := OLD.shared_at;
    END IF;
    RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.protect_conversation_share_columns() IS 'Prevent non-service-role callers from modifying share_token/shared_at on conversations';

CREATE TRIGGER protect_conversation_share_columns
    BEFORE UPDATE ON public.conversations
    FOR EACH ROW EXECUTE FUNCTION public.protect_conversation_share_columns();

-- Users: protect status column
-- Users can update active_profile_id (constrained by RLS) but status
-- can only be changed by service_role (admin actions)
CREATE OR REPLACE FUNCTION public.protect_user_status_column()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF (SELECT auth.role()) <> 'service_role' THEN
        NEW.status := OLD.status;
        NEW.email := OLD.email;
        NEW.external_auth_id := OLD.external_auth_id;
        NEW.email_2fa_enabled := OLD.email_2fa_enabled;
        NEW.two_factor_pending := OLD.two_factor_pending;
    END IF;
    RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.protect_user_status_column() IS 'Prevent non-service-role callers from modifying status, email, external_auth_id, email_2fa_enabled, two_factor_pending on users';

CREATE TRIGGER protect_user_status_column
    BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.protect_user_status_column();
