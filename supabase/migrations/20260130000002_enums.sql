-- Migration: 00002_enums.sql
-- Purpose: Define all enum types for the database
-- Layer: Core (Portable PostgreSQL)

-- User & Profile Enums
CREATE TYPE user_status AS ENUM ('active', 'suspended', 'deleted');
CREATE TYPE profile_type AS ENUM ('owner', 'family_member');
CREATE TYPE gender AS ENUM ('male', 'female', 'other', 'prefer_not_to_say');
CREATE TYPE relationship AS ENUM ('self', 'spouse', 'child', 'parent', 'sibling', 'other');

-- Records Enums
CREATE TYPE record_type AS ENUM ('document', 'imaging');
CREATE TYPE document_format AS ENUM ('pdf', 'jpg', 'png');
CREATE TYPE imaging_modality AS ENUM ('CT', 'MRI', 'XRAY', 'US', 'PET', 'MAMMO', 'OTHER');
CREATE TYPE processing_status AS ENUM ('pending', 'processing', 'completed', 'failed');

-- System Enums
CREATE TYPE share_status AS ENUM ('active', 'expired', 'revoked');
CREATE TYPE subscription_tier AS ENUM ('free', 'basic', 'family');
CREATE TYPE subscription_status AS ENUM ('active', 'cancelled', 'past_due', 'trialing');
CREATE TYPE notification_type AS ENUM ('system', 'upload', 'share', 'subscription', 'ai');
CREATE TYPE notification_priority AS ENUM ('low', 'normal', 'high');
CREATE TYPE app_language AS ENUM ('en', 'ar');
CREATE TYPE app_theme AS ENUM ('light', 'dark', 'system');
