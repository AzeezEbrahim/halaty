-- ==========================================================================
-- FILE: 16_sharing.sql
-- SCHEMA: core
-- DESCRIPTION: Share links, access logging, and PDF export jobs
--
-- TABLES: shares, share_access_logs, share_export_jobs
-- DEPENDS ON: 00_extensions, 01_enums
--
-- NOTES:
--   - shares link to case_studies (FK in 29_foreign_keys.sql)
--   - share_access_logs are append-only audit trail
--   - share_export_jobs track background ZIP generation
-- ==========================================================================

CREATE TABLE public.shares (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    case_study_id uuid NOT NULL,
    share_token text NOT NULL,
    short_code text NOT NULL,
    status public.share_status DEFAULT 'active'::public.share_status NOT NULL,
    requires_password boolean DEFAULT false NOT NULL,
    password_hash text,
    expires_at timestamptz,
    shared_via text,
    -- Live Case Room: video consultation attached to this share. Defaults
    -- ON so a doctor reading the shared report can immediately enter the
    -- room — patient can disable from their dashboard if they don't want
    -- live consultation for a particular share.
    -- `room_name` is a random LiveKit slug created lazily on first token
    -- request; persists across enable/disable so re-enabling keeps the URL
    -- stable. Regenerate to invalidate.
    room_enabled boolean NOT NULL DEFAULT true,
    room_name text,
    room_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT shares_pkey PRIMARY KEY (id),
    CONSTRAINT shares_share_token_key UNIQUE (share_token),
    CONSTRAINT shares_short_code_key UNIQUE (short_code),
    CONSTRAINT shares_room_name_key UNIQUE (room_name),
    CONSTRAINT shares_password_consistency CHECK (NOT requires_password OR password_hash IS NOT NULL)
);
COMMENT ON TABLE public.shares IS 'Access grant for a case study with optional password and expiration';
COMMENT ON COLUMN public.shares.share_token IS 'Long URL-safe token for sharing links';
COMMENT ON COLUMN public.shares.short_code IS 'Short code for manual entry (6-8 characters)';
COMMENT ON COLUMN public.shares.expires_at IS 'NULL means the share never expires';
COMMENT ON COLUMN public.shares.room_enabled IS 'Whether the consultation room attached to this share is currently open';
COMMENT ON COLUMN public.shares.room_name IS 'LiveKit room name (random slug). Stable across enable/disable until regenerated.';

CREATE INDEX idx_shares_case_study_id ON public.shares USING btree (case_study_id);
CREATE INDEX idx_shares_token ON public.shares USING btree (share_token);
CREATE INDEX idx_shares_short_code ON public.shares USING btree (short_code);
CREATE INDEX idx_shares_status ON public.shares USING btree (status) WHERE (status = 'active'::public.share_status);
CREATE INDEX idx_shares_expires_at ON public.shares USING btree (expires_at) WHERE (expires_at IS NOT NULL);

-- ---------------------------------------------------------------------------

CREATE TABLE public.share_access_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    share_id uuid NOT NULL,
    accessed_at timestamptz DEFAULT now() NOT NULL,
    ip_address inet,
    user_agent text,
    latitude float8,
    longitude float8,
    city text,
    country_code text,
    CONSTRAINT share_access_logs_pkey PRIMARY KEY (id)
);
COMMENT ON TABLE public.share_access_logs IS 'Audit trail of share access for security';

CREATE INDEX idx_share_access_logs_share_id ON public.share_access_logs USING btree (share_id);
CREATE INDEX idx_share_access_logs_accessed_at ON public.share_access_logs USING btree (accessed_at DESC);

-- ---------------------------------------------------------------------------

CREATE TABLE public.share_export_jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    share_id uuid NOT NULL,
    status public.processing_status DEFAULT 'pending'::public.processing_status NOT NULL,
    progress_percent integer DEFAULT 0 NOT NULL,
    filename text,
    file_path text,
    file_size_bytes bigint,
    error text,
    started_at timestamptz,
    completed_at timestamptz,
    expires_at timestamptz DEFAULT (now() + interval '24 hours') NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT share_export_jobs_pkey PRIMARY KEY (id),
    CONSTRAINT share_export_jobs_progress_range CHECK (progress_percent >= 0 AND progress_percent <= 100)
);
COMMENT ON TABLE public.share_export_jobs IS 'Background ZIP export jobs for shared case studies';
COMMENT ON COLUMN public.share_export_jobs.file_path IS 'Storage path in share-exports bucket';

CREATE INDEX idx_share_export_jobs_share_id ON public.share_export_jobs USING btree (share_id);
CREATE INDEX idx_share_export_jobs_status ON public.share_export_jobs USING btree (status);
CREATE INDEX idx_share_export_jobs_expires_at ON public.share_export_jobs USING btree (expires_at);
