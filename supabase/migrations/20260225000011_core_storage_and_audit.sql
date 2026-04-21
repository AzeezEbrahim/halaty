-- ==========================================================================
-- FILE: 18_storage_and_audit.sql
-- SCHEMA: core
-- DESCRIPTION: Storage usage tracking, notifications, processing jobs, audit logs
--
-- TABLES: storage_usage, notifications, processing_jobs, audit_logs
-- DEPENDS ON: 00_extensions, 01_enums
--
-- NOTES:
--   - storage_usage.total_bytes is a generated column (sum of all categories)
--   - processing_jobs track async background tasks (OCR, AI extraction)
--   - audit_logs record data changes for compliance
--   - FKs are in 29_foreign_keys.sql
-- ==========================================================================

CREATE TABLE public.storage_usage (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    documents_bytes bigint DEFAULT 0 NOT NULL,
    imaging_bytes bigint DEFAULT 0 NOT NULL,
    avatars_bytes bigint DEFAULT 0 NOT NULL,
    medications_bytes bigint DEFAULT 0 NOT NULL,
    thumbnails_bytes bigint DEFAULT 0 NOT NULL,
    total_bytes bigint GENERATED ALWAYS AS (documents_bytes + imaging_bytes + avatars_bytes + medications_bytes + thumbnails_bytes) STORED,
    documents_count integer DEFAULT 0 NOT NULL,
    imaging_studies_count integer DEFAULT 0 NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT storage_usage_pkey PRIMARY KEY (id),
    CONSTRAINT storage_usage_user_id_key UNIQUE (user_id),
    CONSTRAINT storage_usage_bytes_non_negative CHECK (documents_bytes >= 0 AND imaging_bytes >= 0 AND avatars_bytes >= 0 AND medications_bytes >= 0 AND thumbnails_bytes >= 0),
    CONSTRAINT storage_usage_counts_non_negative CHECK (documents_count >= 0 AND imaging_studies_count >= 0)
);
COMMENT ON TABLE public.storage_usage IS 'Aggregated storage usage by category';
COMMENT ON COLUMN public.storage_usage.total_bytes IS 'Computed sum of all storage categories';

CREATE INDEX idx_storage_usage_user_id ON public.storage_usage USING btree (user_id);

-- ---------------------------------------------------------------------------

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    type public.notification_type NOT NULL,
    priority public.notification_priority DEFAULT 'normal'::public.notification_priority NOT NULL,
    title text NOT NULL,
    message text NOT NULL,
    reference_type text,
    reference_id uuid,
    read_at timestamptz,
    dismissed_at timestamptz,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT notifications_pkey PRIMARY KEY (id),
    CONSTRAINT notifications_title_length CHECK (char_length(title) >= 1 AND char_length(title) <= 255)
);
COMMENT ON TABLE public.notifications IS 'System messages and alerts for users';
COMMENT ON COLUMN public.notifications.read_at IS 'Timestamp when user read the notification';
COMMENT ON COLUMN public.notifications.dismissed_at IS 'Timestamp when user dismissed the notification';

CREATE INDEX idx_notifications_user_id ON public.notifications USING btree (user_id);
CREATE INDEX idx_notifications_type ON public.notifications USING btree (type);
CREATE INDEX idx_notifications_created_at ON public.notifications USING btree (created_at DESC);
CREATE INDEX idx_notifications_unread ON public.notifications USING btree (user_id, created_at DESC) WHERE (read_at IS NULL);

-- ---------------------------------------------------------------------------

CREATE TABLE public.processing_jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    pgboss_job_id text,
    job_type text NOT NULL,
    status public.processing_status DEFAULT 'pending'::public.processing_status NOT NULL,
    document_id uuid,
    imaging_study_id uuid,
    progress_percent integer DEFAULT 0 NOT NULL,
    result jsonb,
    error text,
    started_at timestamptz,
    completed_at timestamptz,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT processing_jobs_pkey PRIMARY KEY (id),
    CONSTRAINT processing_jobs_has_reference CHECK (document_id IS NOT NULL OR imaging_study_id IS NOT NULL),
    CONSTRAINT processing_jobs_progress_range CHECK (progress_percent >= 0 AND progress_percent <= 100)
);
COMMENT ON TABLE public.processing_jobs IS 'Background task tracking for async processing workflows';
COMMENT ON COLUMN public.processing_jobs.pgboss_job_id IS 'Reference to pgboss job queue if using pgboss';
COMMENT ON COLUMN public.processing_jobs.result IS 'JSON output from job completion';

CREATE INDEX idx_processing_jobs_status ON public.processing_jobs USING btree (status);
CREATE INDEX idx_processing_jobs_type ON public.processing_jobs USING btree (job_type);
CREATE INDEX idx_processing_jobs_document_id ON public.processing_jobs USING btree (document_id) WHERE (document_id IS NOT NULL);
CREATE INDEX idx_processing_jobs_imaging_id ON public.processing_jobs USING btree (imaging_study_id) WHERE (imaging_study_id IS NOT NULL);
CREATE INDEX idx_processing_jobs_pending ON public.processing_jobs USING btree (created_at) WHERE (status = 'pending'::public.processing_status);

-- ---------------------------------------------------------------------------

CREATE TABLE public.audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    action text NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    old_values jsonb,
    new_values jsonb,
    ip_address inet,
    user_agent text,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT audit_logs_pkey PRIMARY KEY (id),
    CONSTRAINT audit_logs_action_valid CHECK (action = ANY (ARRAY['insert','update','delete']))
);
COMMENT ON TABLE public.audit_logs IS 'Record of data changes for security and compliance';
COMMENT ON COLUMN public.audit_logs.user_id IS 'User who performed the action (NULL for system)';
COMMENT ON COLUMN public.audit_logs.old_values IS 'State before change (NULL for INSERT)';
COMMENT ON COLUMN public.audit_logs.new_values IS 'State after change (NULL for DELETE)';

CREATE INDEX idx_audit_logs_user_id ON public.audit_logs USING btree (user_id) WHERE (user_id IS NOT NULL);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs USING btree (entity_type, entity_id);
CREATE INDEX idx_audit_logs_action ON public.audit_logs USING btree (action);
CREATE INDEX idx_audit_logs_created_at ON public.audit_logs USING btree (created_at DESC);
