-- Migration: 01009_storage_policies.sql
-- Purpose: Storage bucket access policies
-- Layer: Supabase Overlay (Supabase-specific)

-- =============================================================================
-- Avatars Bucket Policies (Public read, authenticated write)
-- =============================================================================

-- Anyone can view avatars (public bucket)
CREATE POLICY "Avatars are publicly accessible"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'avatars');

-- Users can upload their own avatar
-- Path pattern: {user_id}/avatar.{ext}
CREATE POLICY "Users can upload own avatar"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'avatars'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can update their own avatar
CREATE POLICY "Users can update own avatar"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'avatars'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can delete their own avatar
CREATE POLICY "Users can delete own avatar"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'avatars'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- =============================================================================
-- Documents Bucket Policies
-- =============================================================================

-- Path pattern: {user_id}/{profile_id}/{document_id}.{ext}

-- Users can view their own documents
CREATE POLICY "Users can view own documents"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'documents'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can upload documents to their folders
CREATE POLICY "Users can upload own documents"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'documents'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can update their own documents
CREATE POLICY "Users can update own documents"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'documents'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can delete their own documents
CREATE POLICY "Users can delete own documents"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'documents'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- =============================================================================
-- Imaging Bucket Policies
-- =============================================================================

-- Path pattern: {user_id}/{profile_id}/imaging/{study_id}/{series_id}/{instance_id}.{ext}

-- Users can view their own imaging files
CREATE POLICY "Users can view own imaging"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'imaging'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can upload imaging files
CREATE POLICY "Users can upload own imaging"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'imaging'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can update their own imaging files
CREATE POLICY "Users can update own imaging"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'imaging'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can delete their own imaging files
CREATE POLICY "Users can delete own imaging"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'imaging'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- =============================================================================
-- Medications Bucket Policies
-- =============================================================================

-- Path pattern: {user_id}/{profile_id}/medications/{medication_id}.{ext}

-- Users can view their own medication photos
CREATE POLICY "Users can view own medications"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'medications'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can upload medication photos
CREATE POLICY "Users can upload own medications"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'medications'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can update their own medication photos
CREATE POLICY "Users can update own medications"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'medications'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can delete their own medication photos
CREATE POLICY "Users can delete own medications"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'medications'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- =============================================================================
-- Thumbnails Bucket Policies
-- =============================================================================

-- Path pattern: {user_id}/{profile_id}/thumbnails/{record_type}/{record_id}.{ext}

-- Users can view their own thumbnails
CREATE POLICY "Users can view own thumbnails"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'thumbnails'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can upload thumbnails
CREATE POLICY "Users can upload own thumbnails"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'thumbnails'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can update their own thumbnails
CREATE POLICY "Users can update own thumbnails"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'thumbnails'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- Users can delete their own thumbnails
CREATE POLICY "Users can delete own thumbnails"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'thumbnails'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );
