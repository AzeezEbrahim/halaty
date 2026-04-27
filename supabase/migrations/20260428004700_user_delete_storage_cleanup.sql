-- Extend handle_user_deleted() to also clean up the deleted user's
-- storage objects across all 7 buckets. Without this, every deleted
-- auth.users row leaves orphan files in S3 forever — DB rows cascade,
-- but storage doesn't.
--
-- Path convention is `{authId}/...` per CLAUDE.md (see
-- packages/supabase/src/storage/). Deleting from storage.objects
-- triggers Supabase Storage to remove the underlying S3 file.
--
-- Mirrors supabase/schemas/supabase/51_auth_hooks.sql so a fresh
-- `pnpm db:reset` reproduces the same behavior.

CREATE OR REPLACE FUNCTION public.handle_user_deleted()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
    DELETE FROM public.users WHERE external_auth_id = OLD.id;

    DELETE FROM storage.objects
    WHERE bucket_id IN (
        'avatars', 'documents', 'imaging', 'medications',
        'thumbnails', 'voice-notes', 'share-exports'
    )
      AND name LIKE OLD.id::text || '/%';

    RETURN OLD;
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error in handle_user_deleted for %: %', OLD.id, SQLERRM;
        RETURN OLD;
END;
$$;

COMMENT ON FUNCTION public.handle_user_deleted() IS 'Cleans up public.users (cascades to all FK rows) AND deletes storage objects in all 7 buckets keyed by the auth user id. Without the storage delete, files are orphaned in S3 forever.';
