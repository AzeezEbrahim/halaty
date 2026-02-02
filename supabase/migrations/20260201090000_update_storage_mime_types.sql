-- Migration: 20260201090000_update_storage_mime_types.sql
-- Purpose: Expand documents bucket allowed MIME types to match supported formats
-- Layer: Supabase Overlay (Supabase-specific)

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/tiff',
  'image/gif',
  'image/bmp'
]
WHERE id = 'documents';
