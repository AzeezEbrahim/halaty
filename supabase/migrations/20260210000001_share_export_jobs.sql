-- Migration: 20260210000001_share_export_jobs.sql
-- Purpose: Track asynchronous ZIP export jobs for public share downloads
-- Layer: Supabase Overlay (Supabase-specific)

CREATE TABLE share_export_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    share_id UUID NOT NULL REFERENCES shares(id) ON DELETE CASCADE,
    status processing_status NOT NULL DEFAULT 'pending',
    progress_percent INTEGER NOT NULL DEFAULT 0,
    filename TEXT,
    file_path TEXT,
    file_size_bytes BIGINT,
    error TEXT,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '24 hours'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT share_export_jobs_progress_range CHECK (progress_percent >= 0 AND progress_percent <= 100)
);

CREATE INDEX idx_share_export_jobs_share_id ON share_export_jobs(share_id);
CREATE INDEX idx_share_export_jobs_status ON share_export_jobs(status);
CREATE INDEX idx_share_export_jobs_expires_at ON share_export_jobs(expires_at);

COMMENT ON TABLE share_export_jobs IS 'Background ZIP export jobs for shared case studies';
COMMENT ON COLUMN share_export_jobs.file_path IS 'Storage path in share-exports bucket';

ALTER TABLE share_export_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role has full access to share_export_jobs"
    ON share_export_jobs FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- Private bucket for generated ZIP exports
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'share-exports',
    'share-exports',
    false,
    524288000,
    ARRAY['application/zip']
)
ON CONFLICT (id) DO NOTHING;
