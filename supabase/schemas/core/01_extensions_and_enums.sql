-- =============================================================================
-- 01_extensions_and_enums.sql — Core PostgreSQL extensions and enum types
-- Source of truth: supabase/schemas/core/
-- =============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- =============================================================================
-- Enum Types (13 total)
-- =============================================================================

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
