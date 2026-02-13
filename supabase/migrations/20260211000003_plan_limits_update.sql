-- Migration: plan_limits_update.sql
-- Purpose: Update subscription limits to match new plan structure
--   Free:   2GB storage, 50 docs, 1 DICOM, 20 OCR pages/mo, 5 voice min/mo, 10 AI/mo
--   Basic:  50GB storage, unlimited docs/DICOM, 500 OCR/mo, 120 voice min/mo, unlimited AI
--   Family: 200GB storage, 2000 OCR/mo, 600 voice min/mo, 5 profiles, emergency sharing
-- Layer: Core (Portable PostgreSQL)

-- ============================================================================
-- 1. Add new columns to subscriptions table
-- ============================================================================

ALTER TABLE subscriptions
    ADD COLUMN IF NOT EXISTS max_documents INTEGER NOT NULL DEFAULT 50,
    ADD COLUMN IF NOT EXISTS max_dicom_studies INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS max_ocr_pages_monthly INTEGER NOT NULL DEFAULT 20,
    ADD COLUMN IF NOT EXISTS max_voice_minutes_monthly INTEGER NOT NULL DEFAULT 5,
    ADD COLUMN IF NOT EXISTS max_case_study_records INTEGER NOT NULL DEFAULT 5;

COMMENT ON COLUMN subscriptions.max_documents IS 'Maximum number of document uploads';
COMMENT ON COLUMN subscriptions.max_dicom_studies IS 'Maximum number of DICOM imaging studies';
COMMENT ON COLUMN subscriptions.max_ocr_pages_monthly IS 'Maximum OCR pages per month';
COMMENT ON COLUMN subscriptions.max_voice_minutes_monthly IS 'Maximum voice transcription minutes per month';
COMMENT ON COLUMN subscriptions.max_case_study_records IS 'Maximum records per case study';

-- ============================================================================
-- 2. Update get_tier_limits() to return new columns and updated values
--    Must DROP first because PostgreSQL cannot change return type via REPLACE
-- ============================================================================

DROP FUNCTION IF EXISTS get_tier_limits(subscription_tier);

CREATE FUNCTION get_tier_limits(tier_name subscription_tier)
RETURNS TABLE(
    max_profiles INTEGER,
    max_records INTEGER,
    max_storage_bytes BIGINT,
    max_case_studies INTEGER,
    max_shares INTEGER,
    ai_credits_monthly INTEGER,
    max_documents INTEGER,
    max_dicom_studies INTEGER,
    max_ocr_pages_monthly INTEGER,
    max_voice_minutes_monthly INTEGER,
    max_case_study_records INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        -- max_profiles
        CASE tier_name
            WHEN 'free' THEN 1
            WHEN 'basic' THEN 1
            WHEN 'family' THEN 5
        END,
        -- max_records (kept for backward compat, set to documents + dicom combined ceiling)
        CASE tier_name
            WHEN 'free' THEN 51     -- 50 docs + 1 DICOM
            WHEN 'basic' THEN 999999
            WHEN 'family' THEN 999999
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
            WHEN 'basic' THEN 999999
            WHEN 'family' THEN 999999
        END,
        -- max_shares
        CASE tier_name
            WHEN 'free' THEN 1
            WHEN 'basic' THEN 999999
            WHEN 'family' THEN 999999
        END,
        -- ai_credits_monthly
        CASE tier_name
            WHEN 'free' THEN 10
            WHEN 'basic' THEN 999999
            WHEN 'family' THEN 999999
        END,
        -- max_documents
        CASE tier_name
            WHEN 'free' THEN 50
            WHEN 'basic' THEN 999999
            WHEN 'family' THEN 999999
        END,
        -- max_dicom_studies
        CASE tier_name
            WHEN 'free' THEN 1
            WHEN 'basic' THEN 999999
            WHEN 'family' THEN 999999
        END,
        -- max_ocr_pages_monthly
        CASE tier_name
            WHEN 'free' THEN 20
            WHEN 'basic' THEN 500
            WHEN 'family' THEN 2000
        END,
        -- max_voice_minutes_monthly
        CASE tier_name
            WHEN 'free' THEN 5
            WHEN 'basic' THEN 120
            WHEN 'family' THEN 600
        END,
        -- max_case_study_records
        CASE tier_name
            WHEN 'free' THEN 5
            WHEN 'basic' THEN 999999
            WHEN 'family' THEN 999999
        END;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

COMMENT ON FUNCTION get_tier_limits IS 'Return default resource limits for a subscription tier (updated plan structure)';

-- ============================================================================
-- 3. Update existing subscription rows to match their tier defaults
-- ============================================================================

-- Update free tier subscriptions
UPDATE subscriptions SET
    max_profiles = 1,
    max_records = 51,
    max_storage_bytes = 2147483648,         -- 2 GB
    max_case_studies = 1,
    max_shares = 1,
    max_documents = 50,
    max_dicom_studies = 1,
    max_ocr_pages_monthly = 20,
    max_voice_minutes_monthly = 5,
    max_case_study_records = 5
WHERE tier = 'free';

-- Update basic tier subscriptions
UPDATE subscriptions SET
    max_profiles = 1,
    max_records = 999999,
    max_storage_bytes = 53687091200,        -- 50 GB
    max_case_studies = 999999,
    max_shares = 999999,
    max_documents = 999999,
    max_dicom_studies = 999999,
    max_ocr_pages_monthly = 500,
    max_voice_minutes_monthly = 120,
    max_case_study_records = 999999
WHERE tier = 'basic';

-- Update family tier subscriptions
UPDATE subscriptions SET
    max_profiles = 5,
    max_records = 999999,
    max_storage_bytes = 214748364800,       -- 200 GB
    max_case_studies = 999999,
    max_shares = 999999,
    max_documents = 999999,
    max_dicom_studies = 999999,
    max_ocr_pages_monthly = 2000,
    max_voice_minutes_monthly = 600,
    max_case_study_records = 999999
WHERE tier = 'family';

-- ============================================================================
-- 4. Update AI credits for existing users to match new allocations
-- ============================================================================

-- Free: 10 credits/month
UPDATE ai_credits SET
    credits_monthly_allocation = 10
FROM subscriptions s
WHERE ai_credits.user_id = s.user_id AND s.tier = 'free';

-- Basic: 999999 (unlimited fair use)
UPDATE ai_credits SET
    credits_monthly_allocation = 999999
FROM subscriptions s
WHERE ai_credits.user_id = s.user_id AND s.tier = 'basic';

-- Family: 999999 (unlimited priority)
UPDATE ai_credits SET
    credits_monthly_allocation = 999999
FROM subscriptions s
WHERE ai_credits.user_id = s.user_id AND s.tier = 'family';

-- ============================================================================
-- 5. Update handle_new_user() to populate new columns on signup
-- ============================================================================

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
    -- NOTE: preferred_language and preferred_theme columns were dropped in
    -- 20260210000003_schema_cleanup.sql — do NOT reference them here.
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

    -- Create free subscription with all limit columns
    INSERT INTO public.subscriptions (
        user_id,
        tier,
        status,
        max_profiles,
        max_records,
        max_storage_bytes,
        max_case_studies,
        max_shares,
        max_documents,
        max_dicom_studies,
        max_ocr_pages_monthly,
        max_voice_minutes_monthly,
        max_case_study_records
    )
    VALUES (
        new_user_id,
        'free',
        'active',
        tier_limits.max_profiles,
        tier_limits.max_records,
        tier_limits.max_storage_bytes,
        tier_limits.max_case_studies,
        tier_limits.max_shares,
        tier_limits.max_documents,
        tier_limits.max_dicom_studies,
        tier_limits.max_ocr_pages_monthly,
        tier_limits.max_voice_minutes_monthly,
        tier_limits.max_case_study_records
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
