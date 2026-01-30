-- Migration: 00003_users.sql
-- Purpose: Create users table (account holders)
-- Layer: Core (Portable PostgreSQL)

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    external_auth_id UUID UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    status user_status NOT NULL DEFAULT 'active',
    preferred_language app_language NOT NULL DEFAULT 'en',
    preferred_theme app_theme NOT NULL DEFAULT 'dark',
    active_profile_id UUID, -- FK added after profiles table exists
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

-- Indexes for common queries
CREATE INDEX idx_users_external_auth_id ON users(external_auth_id);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_status ON users(status) WHERE status != 'deleted';

COMMENT ON TABLE users IS 'Account holders who authenticate with the system';
COMMENT ON COLUMN users.external_auth_id IS 'Maps to auth provider user ID (e.g., Supabase auth.users.id)';
COMMENT ON COLUMN users.active_profile_id IS 'Currently selected profile for the user session';
