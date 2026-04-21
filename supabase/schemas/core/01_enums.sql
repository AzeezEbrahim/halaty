-- ==========================================================================
-- FILE: 01_enums.sql
-- SCHEMA: core
-- DESCRIPTION: All custom enum types used across the database
--
-- ENUMS: document_format, gender, imaging_modality, notification_priority,
--        notification_type, processing_status, profile_type, record_type,
--        relationship, share_status, subscription_status, subscription_tier,
--        user_status (13 total)
-- DEPENDS ON: 00_extensions
-- ==========================================================================

CREATE TYPE public.document_format AS ENUM (
    'pdf', 'jpg', 'png', 'jpeg', 'webp', 'heic', 'heif', 'tiff', 'tif', 'gif', 'bmp'
);
COMMENT ON TYPE public.document_format IS 'Supported document file formats: pdf, jpg, jpeg, png, webp, heic, heif, tiff, tif, gif, bmp';

CREATE TYPE public.gender AS ENUM (
    'male', 'female'
);

CREATE TYPE public.imaging_modality AS ENUM (
    'CT', 'MRI', 'XRAY', 'US', 'PET', 'MAMMO', 'OTHER'
);

CREATE TYPE public.notification_priority AS ENUM (
    'low', 'normal', 'high'
);

CREATE TYPE public.notification_type AS ENUM (
    'system', 'upload', 'share', 'subscription', 'ai'
);

CREATE TYPE public.processing_status AS ENUM (
    'pending', 'processing', 'completed', 'failed'
);

CREATE TYPE public.profile_type AS ENUM (
    'owner', 'family_member'
);

CREATE TYPE public.record_type AS ENUM (
    'document', 'imaging'
);

CREATE TYPE public.relationship AS ENUM (
    'self', 'spouse', 'child', 'parent', 'sibling', 'other'
);

CREATE TYPE public.share_status AS ENUM (
    'active', 'expired', 'revoked'
);

CREATE TYPE public.subscription_status AS ENUM (
    'active', 'cancelled', 'past_due', 'trialing'
);

CREATE TYPE public.subscription_tier AS ENUM (
    'free', 'basic', 'family'
);

CREATE TYPE public.user_status AS ENUM (
    'active', 'suspended', 'deleted'
);
