-- Migration: 00009_shares.sql
-- Purpose: Create shares and share_access_logs tables
-- Layer: Core (Portable PostgreSQL)

-- Shares (access grants for case studies)
CREATE TABLE shares (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_study_id UUID NOT NULL REFERENCES case_studies(id) ON DELETE CASCADE,
    share_token TEXT UNIQUE NOT NULL, -- Long URL-safe token
    short_code TEXT UNIQUE NOT NULL, -- Short manual-entry code (6-8 chars)
    status share_status NOT NULL DEFAULT 'active',
    requires_password BOOLEAN NOT NULL DEFAULT false,
    password_hash TEXT, -- bcrypt hash if password-protected
    expires_at TIMESTAMPTZ, -- NULL = never expires
    view_count INTEGER NOT NULL DEFAULT 0,
    shared_via TEXT, -- link, qr, email
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Password hash required if password protection enabled
    CONSTRAINT shares_password_consistency CHECK (
        NOT requires_password OR password_hash IS NOT NULL
    )
);

CREATE INDEX idx_shares_case_study_id ON shares(case_study_id);
CREATE INDEX idx_shares_token ON shares(share_token);
CREATE INDEX idx_shares_short_code ON shares(short_code);
CREATE INDEX idx_shares_status ON shares(status) WHERE status = 'active';
CREATE INDEX idx_shares_expires_at ON shares(expires_at) WHERE expires_at IS NOT NULL;

-- Share Access Logs (tracking who viewed shares)
CREATE TABLE share_access_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    share_id UUID NOT NULL REFERENCES shares(id) ON DELETE CASCADE,
    accessed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ip_address INET,
    user_agent TEXT
);

CREATE INDEX idx_share_access_logs_share_id ON share_access_logs(share_id);
CREATE INDEX idx_share_access_logs_accessed_at ON share_access_logs(accessed_at DESC);

COMMENT ON TABLE shares IS 'Access grant for a case study with optional password and expiration';
COMMENT ON COLUMN shares.share_token IS 'Long URL-safe token for sharing links';
COMMENT ON COLUMN shares.short_code IS 'Short code for manual entry (6-8 characters)';
COMMENT ON COLUMN shares.expires_at IS 'NULL means the share never expires';
COMMENT ON TABLE share_access_logs IS 'Audit trail of share access for security';
