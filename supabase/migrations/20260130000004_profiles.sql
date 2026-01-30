-- Migration: 00004_profiles.sql
-- Purpose: Create profiles table (health record containers)
-- Layer: Core (Portable PostgreSQL)

CREATE TABLE profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile_type profile_type NOT NULL,
    relationship relationship NOT NULL,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL DEFAULT '',
    date_of_birth DATE,
    gender gender NOT NULL DEFAULT 'prefer_not_to_say',
    avatar_url TEXT,
    avatar_color TEXT,
    height_cm DECIMAL(5,2),
    weight_kg DECIMAL(5,2),
    blood_type TEXT,
    allergies TEXT[] NOT NULL DEFAULT '{}',
    chronic_conditions TEXT[] NOT NULL DEFAULT '{}',
    important_notes TEXT NOT NULL DEFAULT '',
    display_order INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Constraints
    CONSTRAINT profiles_display_order_positive CHECK (display_order > 0),
    CONSTRAINT profiles_height_valid CHECK (height_cm IS NULL OR (height_cm >= 0 AND height_cm <= 300)),
    CONSTRAINT profiles_weight_valid CHECK (weight_kg IS NULL OR (weight_kg >= 0 AND weight_kg <= 500)),
    CONSTRAINT profiles_blood_type_valid CHECK (blood_type IS NULL OR blood_type ~ '^(A|B|AB|O)[+-]$')
);

-- One owner profile per user (enforced by unique partial index)
CREATE UNIQUE INDEX idx_profiles_one_owner_per_user
    ON profiles(user_id)
    WHERE profile_type = 'owner';

-- General indexes
CREATE INDEX idx_profiles_user_id ON profiles(user_id);

-- Add FK from users.active_profile_id to profiles.id
ALTER TABLE users
    ADD CONSTRAINT users_active_profile_fk
    FOREIGN KEY (active_profile_id) REFERENCES profiles(id) ON DELETE SET NULL;

COMMENT ON TABLE profiles IS 'Health record container for an individual (owner or family member)';
COMMENT ON COLUMN profiles.profile_type IS 'owner = the account holder, family_member = dependent';
COMMENT ON COLUMN profiles.relationship IS 'Relationship to the account owner';
COMMENT ON COLUMN profiles.display_order IS 'Sort order in profile list (1-based)';
