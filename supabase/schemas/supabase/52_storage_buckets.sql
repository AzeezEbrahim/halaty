-- ==========================================================================
-- FILE: 52_storage_buckets.sql
-- SCHEMA: supabase
-- DESCRIPTION: Supabase Storage buckets and object access policies
--
-- BUCKETS: avatars, documents, imaging, medications, thumbnails,
--          voice-notes, share-exports (7 total)
-- DEPENDS ON: (none — storage schema is provided by Supabase)
--
-- NOTES:
--   - Uses ON CONFLICT to be idempotent on repeated schema loads
--   - All buckets use auth.uid() folder-level access control
--   - avatars bucket is PRIVATE — profile photos can be PHI-adjacent for
--     medical patients. They are served via short-lived signed URLs
--     (authenticated UI: /api/avatar proxy; public shares: server-signed
--     in the share route). DiceBear fallback avatars are external URLs and
--     never touch this bucket.
-- ==========================================================================

-- Storage buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
    ('avatars', 'avatars', false, 5242880,
     '{image/jpeg,image/png,image/webp}'),
    ('documents', 'documents', false, 52428800,
     '{application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,image/tiff,image/gif,image/bmp}'),
    ('imaging', 'imaging', false, 104857600,
     '{application/dicom,application/octet-stream,image/jpeg,image/png}'),
    ('medications', 'medications', false, 10485760,
     '{image/jpeg,image/png,image/webp}'),
    ('thumbnails', 'thumbnails', false, 1048576,
     '{image/jpeg,image/png,image/webp}'),
    ('voice-notes', 'voice-notes', false, 26214400,
     '{audio/webm,audio/mp4,audio/mpeg,audio/ogg,audio/wav,audio/x-m4a,audio/aac}'),
    ('share-exports', 'share-exports', false, 524288000,
     '{application/zip}')
ON CONFLICT (id) DO NOTHING;

-- =========================================================================
-- STORAGE POLICIES — Avatars (private bucket, owner-scoped)
-- =========================================================================

CREATE POLICY "Users can view own avatar"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'avatars'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can upload own avatar"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'avatars'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can update own avatar"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'avatars'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete own avatar"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'avatars'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- =========================================================================
-- STORAGE POLICIES — Documents (private bucket)
-- =========================================================================

CREATE POLICY "Users can view own documents"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'documents'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can upload own documents"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'documents'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can update own documents"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'documents'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete own documents"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'documents'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- =========================================================================
-- STORAGE POLICIES — Imaging (private bucket)
-- =========================================================================

CREATE POLICY "Users can view own imaging"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'imaging'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can upload own imaging"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'imaging'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can update own imaging"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'imaging'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete own imaging"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'imaging'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- =========================================================================
-- STORAGE POLICIES — Medications (private bucket)
-- =========================================================================

CREATE POLICY "Users can view own medications"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'medications'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can upload own medications"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'medications'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can update own medications"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'medications'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete own medications"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'medications'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- =========================================================================
-- STORAGE POLICIES — Thumbnails (private bucket)
-- =========================================================================

CREATE POLICY "Users can view own thumbnails"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'thumbnails'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can upload own thumbnails"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'thumbnails'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can update own thumbnails"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'thumbnails'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete own thumbnails"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'thumbnails'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- =========================================================================
-- STORAGE POLICIES — Voice Notes (private bucket)
-- =========================================================================

CREATE POLICY "Users can view own voice notes files"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'voice-notes'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can upload own voice notes files"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'voice-notes'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can update own voice notes files"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'voice-notes'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete own voice notes files"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'voice-notes'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- =========================================================================
-- STORAGE POLICIES — Share Exports (private bucket)
-- NOTE: Only service_role uploads ZIP exports. Users can view/delete their own.
-- =========================================================================

CREATE POLICY "Users can view own share exports"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'share-exports'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete own share exports"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'share-exports'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );
