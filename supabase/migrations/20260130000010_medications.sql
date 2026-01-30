-- Migration: 00010_medications.sql
-- Purpose: Create medications table
-- Layer: Core (Portable PostgreSQL)

CREATE TABLE medications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    dosage TEXT, -- e.g., "500mg"
    frequency TEXT, -- e.g., "twice daily"
    instructions TEXT NOT NULL DEFAULT '',
    start_date DATE,
    end_date DATE,
    is_active BOOLEAN NOT NULL DEFAULT true,
    photo_path TEXT, -- Storage path for medication photo
    prescribed_by TEXT, -- Doctor name
    prescribed_for TEXT, -- Condition being treated
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT medications_name_length CHECK (char_length(name) BETWEEN 1 AND 255),
    CONSTRAINT medications_date_order CHECK (
        start_date IS NULL OR end_date IS NULL OR start_date <= end_date
    )
);

CREATE INDEX idx_medications_profile_id ON medications(profile_id);
CREATE INDEX idx_medications_active ON medications(profile_id) WHERE is_active = true;
CREATE INDEX idx_medications_name ON medications(name);

COMMENT ON TABLE medications IS 'Tracked medication with dosage, frequency, and status';
COMMENT ON COLUMN medications.photo_path IS 'Storage path: {user_id}/{profile_id}/{med_id}.{ext}';
COMMENT ON COLUMN medications.is_active IS 'Currently taking this medication';
