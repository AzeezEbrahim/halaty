-- ==========================================================================
-- FILE: 51_auth_hooks.sql
-- SCHEMA: supabase
-- DESCRIPTION: Auth trigger that runs when a new user signs up
--
-- FUNCTIONS: handle_new_user
-- TRIGGERS: on_auth_user_created (on auth.users)
-- DEPENDS ON: core/10_users, core/17_subscriptions, core/30_functions
--
-- NOTES:
--   - Creates user record, owner profile, subscription, AI credits,
--     and storage usage tracking on signup
--   - Uses get_tier_limits() for default free-tier limits
--   - Catches errors to avoid breaking auth flow
-- ==========================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    new_user_id UUID;
    new_profile_id UUID;
    tier_limits RECORD;
BEGIN
    -- Create user record (phone from auth metadata, like first_name/last_name)
    INSERT INTO public.users (
        external_auth_id,
        email,
        phone,
        status
    )
    VALUES (
        NEW.id,
        NEW.email,
        LEFT(NEW.raw_user_meta_data->>'phone', 30),
        'active'
    )
    RETURNING id INTO new_user_id;

    -- Create default owner profile
    -- Extract first_name and last_name from auth metadata if provided during signup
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
        LEFT(COALESCE(
            NEW.raw_user_meta_data->>'first_name',
            SPLIT_PART(NEW.email, '@', 1) -- Fallback to email prefix
        ), 100),
        LEFT(COALESCE(NEW.raw_user_meta_data->>'last_name', ''), 100),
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
        max_storage_bytes,
        max_case_studies,
        max_shares,
        max_documents,
        max_dicom_studies,
        max_ocr_pages_monthly,
        max_voice_note_duration_seconds,
        max_case_study_records,
        max_voice_notes,
        max_medications
    )
    VALUES (
        new_user_id,
        'free',
        'active',
        tier_limits.max_profiles,
        tier_limits.max_storage_bytes,
        tier_limits.max_case_studies,
        tier_limits.max_shares,
        tier_limits.max_documents,
        tier_limits.max_dicom_studies,
        tier_limits.max_ocr_pages_monthly,
        tier_limits.max_voice_note_duration_seconds,
        tier_limits.max_case_study_records,
        tier_limits.max_voice_notes,
        tier_limits.max_medications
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
        -- Log error but don't fail auth
        RAISE WARNING 'Error in handle_new_user: %', SQLERRM;
        RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.handle_new_user() IS 'Creates user record, owner profile, subscription, and AI credits when a new user signs up';

-- Trigger on auth.users (Supabase-specific)
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==========================================================================
-- handle_user_deleted
-- Mirrors handle_new_user — keeps public.users in sync when an admin (or
-- the user themself via account-deletion flow) deletes the auth.users row
-- via Supabase Studio / Auth Admin API.
--
-- Without this, public.users becomes orphaned: the email stays "taken"
-- so the same person can't sign up again with the same email, and all the
-- cascaded data (profiles, subscriptions, ai_credits, voice_notes,
-- documents, imaging, conversations, etc.) lingers indefinitely.
-- ==========================================================================
CREATE OR REPLACE FUNCTION public.handle_user_deleted()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
    -- All 12 tables that FK public.users.id have ON DELETE CASCADE,
    -- so this single delete tears down the whole user graph.
    DELETE FROM public.users WHERE external_auth_id = OLD.id;

    -- Storage cleanup. The 7 buckets store everything keyed by the
    -- auth user id — the path convention is `{authId}/...` per
    -- CLAUDE.md. Deleting rows from storage.objects causes Supabase
    -- Storage to remove the underlying S3 files on the next sweep.
    -- Without this, every deleted user leaves orphan documents,
    -- imaging studies, voice notes, and avatars in storage forever.
    DELETE FROM storage.objects
    WHERE bucket_id IN (
        'avatars', 'documents', 'imaging', 'medications',
        'thumbnails', 'voice-notes', 'share-exports'
    )
      AND name LIKE OLD.id::text || '/%';

    RETURN OLD;
EXCEPTION
    WHEN OTHERS THEN
        -- Don't block auth.users deletion if cleanup fails — admin can
        -- always re-run cleanup manually. Log so we notice via Sentry.
        RAISE WARNING 'Error in handle_user_deleted for %: %', OLD.id, SQLERRM;
        RETURN OLD;
END;
$$;
COMMENT ON FUNCTION public.handle_user_deleted() IS 'Cleans up public.users (cascades to all FK rows) AND deletes storage objects in all 7 buckets keyed by the auth user id. Without the storage delete, files are orphaned in S3 forever.';

CREATE TRIGGER on_auth_user_deleted
    AFTER DELETE ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_user_deleted();
