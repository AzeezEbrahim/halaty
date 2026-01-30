-- Migration: 01008_storage_buckets.sql
-- Purpose: Create storage buckets for file uploads
-- Layer: Supabase Overlay (Supabase-specific)

-- =============================================================================
-- Storage Buckets
-- =============================================================================

-- Avatars bucket - User profile pictures
-- Max size: 5MB
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'avatars',
    'avatars',
    true, -- Public read access for profile pictures
    5242880, -- 5MB
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Documents bucket - Medical documents (PDFs, images)
-- Max size: 50MB
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'documents',
    'documents',
    false, -- Private, requires auth
    52428800, -- 50MB
    ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

-- Imaging bucket - DICOM and medical imaging files
-- Max size: 100MB
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'imaging',
    'imaging',
    false, -- Private, requires auth
    104857600, -- 100MB
    ARRAY['application/dicom', 'application/octet-stream', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

-- Medications bucket - Medication photos
-- Max size: 10MB
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'medications',
    'medications',
    false, -- Private, requires auth
    10485760, -- 10MB
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Thumbnails bucket - Preview images for documents/imaging
-- Max size: 1MB
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'thumbnails',
    'thumbnails',
    false, -- Private, requires auth
    1048576, -- 1MB
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Note: Cannot add COMMENT to storage.buckets as it's owned by supabase_admin
