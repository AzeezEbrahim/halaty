-- Migration: schema_cleanup.sql
-- Purpose: Drop unused columns and enums to clean up schema before Polar integration
-- Layer: Core

-- =============================================================================
-- 1. Drop unused columns from users table
-- =============================================================================

-- preferred_language: handled by next-intl cookies, never queried in app code
ALTER TABLE users DROP COLUMN IF EXISTS preferred_language;

-- preferred_theme: handled by next-themes localStorage, never queried in app code
ALTER TABLE users DROP COLUMN IF EXISTS preferred_theme;

-- deleted_at: soft delete never implemented
ALTER TABLE users DROP COLUMN IF EXISTS deleted_at;

-- =============================================================================
-- 2. Drop unused columns from imaging_studies table
-- =============================================================================

-- total_size_bytes: never calculated or queried, can be computed from instances if needed
ALTER TABLE imaging_studies DROP COLUMN IF EXISTS total_size_bytes;

-- =============================================================================
-- 3. Drop unused column from shares table
-- =============================================================================

-- view_count: never incremented (always 0), share_access_logs tracks actual views
ALTER TABLE shares DROP COLUMN IF EXISTS view_count;

-- =============================================================================
-- 4. Drop unused enums (only used by dropped columns)
-- =============================================================================

DROP TYPE IF EXISTS app_language;
DROP TYPE IF EXISTS app_theme;

-- =============================================================================
-- 5. Update handle_new_user() to remove references to dropped columns
-- =============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
    new_user_id UUID;
    new_profile_id UUID;
    tier_limits RECORD;
BEGIN
    -- Create user record
    INSERT INTO public.users (
        external_auth_id,
        email,
        status
    )
    VALUES (
        NEW.id,
        NEW.email,
        'active'
    )
    RETURNING id INTO new_user_id;

    -- Create default owner profile
    INSERT INTO public.profiles (
        user_id,
        profile_type,
        relationship,
        first_name,
        last_name,
        display_order
    )
    VALUES (
        new_user_id,
        'owner',
        'self',
        COALESCE(
            NEW.raw_user_meta_data->>'first_name',
            SPLIT_PART(NEW.email, '@', 1)
        ),
        COALESCE(NEW.raw_user_meta_data->>'last_name', ''),
        1
    )
    RETURNING id INTO new_profile_id;

    -- Set active profile
    UPDATE public.users
    SET active_profile_id = new_profile_id
    WHERE id = new_user_id;

    -- Get default tier limits
    SELECT * INTO tier_limits FROM get_tier_limits('free');

    -- Create free subscription
    INSERT INTO public.subscriptions (
        user_id,
        tier,
        status,
        max_profiles,
        max_records,
        max_storage_bytes,
        max_case_studies,
        max_shares
    )
    VALUES (
        new_user_id,
        'free',
        'active',
        tier_limits.max_profiles,
        tier_limits.max_records,
        tier_limits.max_storage_bytes,
        tier_limits.max_case_studies,
        tier_limits.max_shares
    );

    -- Create AI credits for first period
    INSERT INTO public.ai_credits (
        user_id,
        credits_remaining,
        credits_monthly_allocation,
        period_start,
        period_end
    )
    VALUES (
        new_user_id,
        tier_limits.ai_credits_monthly,
        tier_limits.ai_credits_monthly,
        date_trunc('month', now()),
        date_trunc('month', now()) + interval '1 month'
    );

    -- Create storage usage tracking
    INSERT INTO public.storage_usage (user_id)
    VALUES (new_user_id);

    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error in handle_new_user: %', SQLERRM;
        RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.handle_new_user IS 'Creates user record, owner profile, subscription, and AI credits when a new user signs up';
