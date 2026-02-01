-- Migration: 20260130001013_expand_document_formats.sql
-- Purpose: Expand document_format enum to support more image types
-- Layer: Core (Portable PostgreSQL)

-- Add new values to the document_format enum
-- PostgreSQL allows adding values to enums without recreating the type
ALTER TYPE document_format ADD VALUE IF NOT EXISTS 'jpeg';
ALTER TYPE document_format ADD VALUE IF NOT EXISTS 'webp';
ALTER TYPE document_format ADD VALUE IF NOT EXISTS 'heic';
ALTER TYPE document_format ADD VALUE IF NOT EXISTS 'heif';
ALTER TYPE document_format ADD VALUE IF NOT EXISTS 'tiff';
ALTER TYPE document_format ADD VALUE IF NOT EXISTS 'tif';
ALTER TYPE document_format ADD VALUE IF NOT EXISTS 'gif';
ALTER TYPE document_format ADD VALUE IF NOT EXISTS 'bmp';

COMMENT ON TYPE document_format IS 'Supported document file formats: pdf, jpg, jpeg, png, webp, heic, heif, tiff, tif, gif, bmp';
