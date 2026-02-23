-- =============================================================================
-- 02_tables.sql — All tables, constraints, indexes, and foreign keys
-- Source of truth: supabase/schemas/core/
-- =============================================================================

-- =============================================================================
-- USERS
-- =============================================================================

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    external_auth_id uuid NOT NULL,
    email text NOT NULL,
    phone text,
    status public.user_status DEFAULT 'active'::public.user_status NOT NULL,
    active_profile_id uuid,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    email_2fa_enabled boolean DEFAULT false NOT NULL,
    CONSTRAINT users_pkey PRIMARY KEY (id),
    CONSTRAINT users_email_key UNIQUE (email),
    CONSTRAINT users_external_auth_id_key UNIQUE (external_auth_id)
);
COMMENT ON TABLE public.users IS 'Account holders who authenticate with the system';
COMMENT ON COLUMN public.users.external_auth_id IS 'Maps to auth provider user ID (e.g., Supabase auth.users.id)';
COMMENT ON COLUMN public.users.active_profile_id IS 'Currently selected profile for the user session';

CREATE INDEX idx_users_email ON public.users USING btree (email);
CREATE INDEX idx_users_external_auth_id ON public.users USING btree (external_auth_id);
CREATE INDEX idx_users_status ON public.users USING btree (status) WHERE (status <> 'deleted'::public.user_status);

-- =============================================================================
-- PROFILES
-- =============================================================================

CREATE TABLE public.profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    profile_type public.profile_type NOT NULL,
    relationship public.relationship NOT NULL,
    first_name text NOT NULL,
    last_name text DEFAULT ''::text NOT NULL,
    date_of_birth date,
    gender public.gender,
    avatar_url text,
    avatar_color text,
    height_cm numeric(5,2),
    weight_kg numeric(5,2),
    blood_type text,
    allergies text[] DEFAULT '{}'::text[] NOT NULL,
    chronic_conditions text[] DEFAULT '{}'::text[] NOT NULL,
    important_notes text DEFAULT ''::text NOT NULL,
    is_smoker boolean DEFAULT false NOT NULL,
    is_nicotine_user boolean DEFAULT false NOT NULL,
    family_chronic_diseases text[] DEFAULT '{}'::text[] NOT NULL,
    display_order integer DEFAULT 1 NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT profiles_pkey PRIMARY KEY (id),
    CONSTRAINT profiles_blood_type_valid CHECK (blood_type IS NULL OR blood_type ~ '^(A|B|AB|O)[+-]$'),
    CONSTRAINT profiles_display_order_positive CHECK (display_order > 0),
    CONSTRAINT profiles_height_valid CHECK (height_cm IS NULL OR (height_cm >= 0 AND height_cm <= 300)),
    CONSTRAINT profiles_weight_valid CHECK (weight_kg IS NULL OR (weight_kg >= 0 AND weight_kg <= 500))
);
COMMENT ON TABLE public.profiles IS 'Health record container for an individual (owner or family member)';
COMMENT ON COLUMN public.profiles.profile_type IS 'owner = the account holder, family_member = dependent';
COMMENT ON COLUMN public.profiles.relationship IS 'Relationship to the account owner';
COMMENT ON COLUMN public.profiles.display_order IS 'Sort order in profile list (1-based)';

CREATE INDEX idx_profiles_user_id ON public.profiles USING btree (user_id);
CREATE UNIQUE INDEX idx_profiles_one_owner_per_user ON public.profiles USING btree (user_id) WHERE (profile_type = 'owner'::public.profile_type);

-- =============================================================================
-- DOCUMENTS
-- =============================================================================

CREATE TABLE public.documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    title text NOT NULL,
    file_path text NOT NULL,
    file_name text NOT NULL,
    file_size_bytes bigint NOT NULL,
    file_format public.document_format NOT NULL,
    document_date date,
    hospital_name text,
    doctor_name text,
    notes text DEFAULT ''::text NOT NULL,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    processing_status public.processing_status DEFAULT 'pending'::public.processing_status NOT NULL,
    extracted_text text,
    ai_summary text,
    thumbnail_path text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT documents_pkey PRIMARY KEY (id),
    CONSTRAINT documents_file_size_valid CHECK (file_size_bytes > 0 AND file_size_bytes <= 52428800),
    CONSTRAINT documents_title_length CHECK (char_length(title) >= 1 AND char_length(title) <= 255)
);
COMMENT ON TABLE public.documents IS 'Uploaded file (PDF/JPG/PNG) containing health information';
COMMENT ON COLUMN public.documents.file_path IS 'Storage path in format: {user_id}/{profile_id}/{doc_id}.{ext}';
COMMENT ON COLUMN public.documents.processing_status IS 'AI/OCR processing state';
COMMENT ON COLUMN public.documents.extracted_text IS 'OCR extracted text content';
COMMENT ON COLUMN public.documents.ai_summary IS 'AI-generated summary of the document';

CREATE INDEX idx_documents_profile_id ON public.documents USING btree (profile_id);
CREATE INDEX idx_documents_document_date ON public.documents USING btree (document_date DESC NULLS LAST);
CREATE INDEX idx_documents_processing_status ON public.documents USING btree (processing_status);
CREATE INDEX idx_documents_tags ON public.documents USING gin (tags);

-- =============================================================================
-- IMAGING STUDIES / SERIES / INSTANCES
-- =============================================================================

CREATE TABLE public.imaging_studies (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    title text NOT NULL,
    study_instance_uid text NOT NULL,
    study_date date,
    modality public.imaging_modality NOT NULL,
    body_part text,
    series_count integer DEFAULT 0 NOT NULL,
    image_count integer DEFAULT 0 NOT NULL,
    folder_path text NOT NULL,
    processing_status public.processing_status DEFAULT 'pending'::public.processing_status NOT NULL,
    ai_summary text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT imaging_studies_pkey PRIMARY KEY (id),
    CONSTRAINT imaging_studies_profile_study_uid_unique UNIQUE (profile_id, study_instance_uid)
);
COMMENT ON TABLE public.imaging_studies IS 'DICOM medical imaging study containing series and instances';
COMMENT ON COLUMN public.imaging_studies.study_instance_uid IS 'DICOM Study Instance UID (globally unique)';
COMMENT ON COLUMN public.imaging_studies.folder_path IS 'Storage folder: {user_id}/{profile_id}/{study_id}/';

CREATE INDEX idx_imaging_studies_profile_id ON public.imaging_studies USING btree (profile_id);
CREATE INDEX idx_imaging_studies_study_date ON public.imaging_studies USING btree (study_date DESC NULLS LAST);
CREATE INDEX idx_imaging_studies_modality ON public.imaging_studies USING btree (modality);
CREATE INDEX idx_imaging_studies_study_uid ON public.imaging_studies USING btree (study_instance_uid);

CREATE TABLE public.imaging_series (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    study_id uuid NOT NULL,
    series_instance_uid text NOT NULL,
    series_number integer,
    modality public.imaging_modality NOT NULL,
    image_count integer DEFAULT 0 NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    series_description text,
    CONSTRAINT imaging_series_pkey PRIMARY KEY (id),
    CONSTRAINT imaging_series_study_series_uid_unique UNIQUE (study_id, series_instance_uid)
);
COMMENT ON TABLE public.imaging_series IS 'DICOM series within a study';
COMMENT ON COLUMN public.imaging_series.series_description IS 'DICOM SeriesDescription (0008,103E) - descriptive name of the series';

CREATE INDEX idx_imaging_series_study_id ON public.imaging_series USING btree (study_id);

CREATE TABLE public.imaging_instances (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    series_id uuid NOT NULL,
    sop_instance_uid text NOT NULL,
    instance_number integer,
    file_path text NOT NULL,
    width integer,
    height integer,
    created_at timestamptz DEFAULT now() NOT NULL,
    dicom_metadata jsonb,
    sop_class_uid text,
    CONSTRAINT imaging_instances_pkey PRIMARY KEY (id),
    CONSTRAINT imaging_instances_sop_instance_uid_key UNIQUE (sop_instance_uid)
);
COMMENT ON TABLE public.imaging_instances IS 'Individual DICOM image within a series';
COMMENT ON COLUMN public.imaging_instances.dicom_metadata IS 'Cached DICOMweb JSON metadata parsed from the DICOM file';
COMMENT ON COLUMN public.imaging_instances.sop_class_uid IS 'DICOM SOP Class UID for OHIF display set matching';

CREATE INDEX idx_imaging_instances_series_id ON public.imaging_instances USING btree (series_id);
CREATE INDEX idx_imaging_instances_sop_uid ON public.imaging_instances USING btree (sop_instance_uid);

-- =============================================================================
-- LAB RESULTS
-- =============================================================================

CREATE TABLE public.lab_results (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    test_name text NOT NULL,
    test_code text,
    value numeric(18,6) NOT NULL,
    unit text NOT NULL,
    reference_min numeric(18,6),
    reference_max numeric(18,6),
    is_abnormal boolean DEFAULT false NOT NULL,
    is_critical boolean DEFAULT false NOT NULL,
    test_date date,
    extraction_confidence numeric(3,2),
    verified_by_user boolean DEFAULT false NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT lab_results_pkey PRIMARY KEY (id),
    CONSTRAINT lab_results_confidence_range CHECK (extraction_confidence IS NULL OR (extraction_confidence >= 0 AND extraction_confidence <= 1))
);
COMMENT ON TABLE public.lab_results IS 'Extracted test result from a document';
COMMENT ON COLUMN public.lab_results.test_code IS 'LOINC code if available for interoperability';
COMMENT ON COLUMN public.lab_results.extraction_confidence IS 'AI confidence score 0.00-1.00';

CREATE INDEX idx_lab_results_profile_id ON public.lab_results USING btree (profile_id);
CREATE INDEX idx_lab_results_document_id ON public.lab_results USING btree (document_id);
CREATE INDEX idx_lab_results_test_name ON public.lab_results USING btree (test_name);
CREATE INDEX idx_lab_results_test_date ON public.lab_results USING btree (test_date DESC NULLS LAST);
CREATE INDEX idx_lab_results_abnormal ON public.lab_results USING btree (profile_id) WHERE (is_abnormal = true);

-- =============================================================================
-- VITAL SIGNS
-- =============================================================================

CREATE TABLE public.vital_signs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    document_id uuid,
    vital_type text NOT NULL,
    value_primary numeric(10,2) NOT NULL,
    value_secondary numeric(10,2),
    unit text NOT NULL,
    measurement_date date,
    measurement_method text,
    notes text DEFAULT ''::text NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT vital_signs_pkey PRIMARY KEY (id)
);
COMMENT ON TABLE public.vital_signs IS 'Health measurement (blood pressure, heart rate, etc.)';
COMMENT ON COLUMN public.vital_signs.value_primary IS 'Primary value (systolic for BP)';
COMMENT ON COLUMN public.vital_signs.value_secondary IS 'Secondary value (diastolic for BP)';

CREATE INDEX idx_vital_signs_profile_id ON public.vital_signs USING btree (profile_id);
CREATE INDEX idx_vital_signs_type_date ON public.vital_signs USING btree (vital_type, measurement_date DESC NULLS LAST);

-- =============================================================================
-- CASE STUDIES & ITEMS
-- =============================================================================

CREATE TABLE public.case_studies (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    created_by_user_id uuid NOT NULL,
    title text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    voice_note_id uuid,
    profile_visibility jsonb DEFAULT '{"showName": true, "showGender": true, "showAllergies": true, "showBloodType": true, "showContactInfo": true, "showDateOfBirth": true, "showMeasurements": true, "showProfileImage": true, "showImportantNotes": true, "showChronicConditions": true, "showSmokerStatus": true, "showNicotineStatus": true, "showFamilyChronicDiseases": true}'::jsonb NOT NULL,
    CONSTRAINT case_studies_pkey PRIMARY KEY (id),
    CONSTRAINT case_studies_title_length CHECK (char_length(title) >= 1 AND char_length(title) <= 255)
);
COMMENT ON TABLE public.case_studies IS 'Curated collection of documents/images for sharing with healthcare providers';
COMMENT ON COLUMN public.case_studies.description IS 'Notes/message for the doctor viewing this case study';
COMMENT ON COLUMN public.case_studies.voice_note_id IS 'Optional voice note attached to this case study';

CREATE INDEX idx_case_studies_profile_id ON public.case_studies USING btree (profile_id);
CREATE INDEX idx_case_studies_user_id ON public.case_studies USING btree (created_by_user_id);

CREATE TABLE public.case_study_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    case_study_id uuid NOT NULL,
    document_id uuid,
    imaging_study_id uuid,
    display_order integer DEFAULT 1 NOT NULL,
    context_notes text DEFAULT ''::text NOT NULL,
    include_ai_summary boolean DEFAULT true NOT NULL,
    include_extracted_data boolean DEFAULT true NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    medication_id uuid,
    linked_imaging_item_id uuid,
    CONSTRAINT case_study_items_pkey PRIMARY KEY (id),
    CONSTRAINT case_study_items_display_order_positive CHECK (display_order > 0),
    CONSTRAINT case_study_items_has_reference CHECK (document_id IS NOT NULL OR imaging_study_id IS NOT NULL OR medication_id IS NOT NULL)
);
COMMENT ON TABLE public.case_study_items IS 'Links documents/imaging to a case study with display options';

CREATE INDEX idx_case_study_items_case_id ON public.case_study_items USING btree (case_study_id);
CREATE INDEX idx_case_study_items_document_id ON public.case_study_items USING btree (document_id) WHERE (document_id IS NOT NULL);
CREATE INDEX idx_case_study_items_imaging_id ON public.case_study_items USING btree (imaging_study_id) WHERE (imaging_study_id IS NOT NULL);
CREATE INDEX idx_case_study_items_medication_id ON public.case_study_items USING btree (medication_id) WHERE (medication_id IS NOT NULL);
CREATE INDEX idx_case_study_items_linked_imaging ON public.case_study_items USING btree (linked_imaging_item_id) WHERE (linked_imaging_item_id IS NOT NULL);

-- =============================================================================
-- SHARES & ACCESS LOGS
-- =============================================================================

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
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT shares_pkey PRIMARY KEY (id),
    CONSTRAINT shares_share_token_key UNIQUE (share_token),
    CONSTRAINT shares_short_code_key UNIQUE (short_code),
    CONSTRAINT shares_password_consistency CHECK (NOT requires_password OR password_hash IS NOT NULL)
);
COMMENT ON TABLE public.shares IS 'Access grant for a case study with optional password and expiration';
COMMENT ON COLUMN public.shares.share_token IS 'Long URL-safe token for sharing links';
COMMENT ON COLUMN public.shares.short_code IS 'Short code for manual entry (6-8 characters)';
COMMENT ON COLUMN public.shares.expires_at IS 'NULL means the share never expires';

CREATE INDEX idx_shares_case_study_id ON public.shares USING btree (case_study_id);
CREATE INDEX idx_shares_token ON public.shares USING btree (share_token);
CREATE INDEX idx_shares_short_code ON public.shares USING btree (short_code);
CREATE INDEX idx_shares_status ON public.shares USING btree (status) WHERE (status = 'active'::public.share_status);
CREATE INDEX idx_shares_expires_at ON public.shares USING btree (expires_at) WHERE (expires_at IS NOT NULL);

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

-- =============================================================================
-- MEDICATIONS
-- =============================================================================

CREATE TABLE public.medications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    name text NOT NULL,
    instructions text DEFAULT ''::text NOT NULL,
    start_date date,
    end_date date,
    is_active boolean DEFAULT true NOT NULL,
    photo_path text,
    prescribed_by text,
    prescribed_for text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    prescription_document_id uuid,
    related_imaging_id uuid,
    dosage_amount numeric(10,2),
    dosage_unit text,
    frequency_count integer,
    frequency_unit text,
    CONSTRAINT medications_pkey PRIMARY KEY (id),
    CONSTRAINT medications_name_length CHECK (char_length(name) >= 1 AND char_length(name) <= 255),
    CONSTRAINT medications_date_order CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date),
    CONSTRAINT medications_dosage_amount_positive CHECK (dosage_amount IS NULL OR dosage_amount > 0),
    CONSTRAINT medications_dosage_both_or_neither CHECK ((dosage_amount IS NULL AND dosage_unit IS NULL) OR (dosage_amount IS NOT NULL AND dosage_unit IS NOT NULL)),
    CONSTRAINT medications_dosage_unit_valid CHECK (dosage_unit IS NULL OR dosage_unit = ANY (ARRAY['mg','g','mcg','ml','IU','tablet','capsule','drop','puff','patch','unit'])),
    CONSTRAINT medications_frequency_unit_valid CHECK (frequency_unit IS NULL OR frequency_unit = ANY (ARRAY['hour','day','week','month','year','as_needed'])),
    CONSTRAINT medications_frequency_consistency CHECK (
        (frequency_unit IS NULL AND frequency_count IS NULL) OR
        (frequency_unit = 'as_needed' AND frequency_count IS NULL) OR
        (frequency_unit IN ('hour','day','week','month','year') AND frequency_count IS NOT NULL AND frequency_count >= 1)
    )
);
COMMENT ON TABLE public.medications IS 'Tracked medication with dosage, frequency, and status';
COMMENT ON COLUMN public.medications.is_active IS 'Currently taking this medication';
COMMENT ON COLUMN public.medications.photo_path IS 'Storage path: {user_id}/{profile_id}/{med_id}.{ext}';
COMMENT ON COLUMN public.medications.prescription_document_id IS 'Optional link to prescription document';
COMMENT ON COLUMN public.medications.related_imaging_id IS 'Optional link to related imaging study';
COMMENT ON COLUMN public.medications.dosage_amount IS 'Numeric dosage amount, e.g. 500';
COMMENT ON COLUMN public.medications.dosage_unit IS 'Dosage unit: mg, g, mcg, ml, IU, tablet, capsule, drop, puff, patch, unit';
COMMENT ON COLUMN public.medications.frequency_count IS 'Interval count, e.g. 4 for every 4 hours, 1 for daily, 3 for every 3 months';
COMMENT ON COLUMN public.medications.frequency_unit IS 'Interval unit: hour, day, week, month, year, as_needed';

CREATE INDEX idx_medications_profile_id ON public.medications USING btree (profile_id);
CREATE INDEX idx_medications_name ON public.medications USING btree (name);
CREATE INDEX idx_medications_active ON public.medications USING btree (profile_id) WHERE (is_active = true);
CREATE INDEX idx_medications_document ON public.medications USING btree (prescription_document_id) WHERE (prescription_document_id IS NOT NULL);
CREATE INDEX idx_medications_imaging ON public.medications USING btree (related_imaging_id) WHERE (related_imaging_id IS NOT NULL);

-- =============================================================================
-- SUBSCRIPTIONS
-- =============================================================================

CREATE TABLE public.subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    tier public.subscription_tier DEFAULT 'free'::public.subscription_tier NOT NULL,
    status public.subscription_status DEFAULT 'active'::public.subscription_status NOT NULL,
    polar_subscription_id text,
    max_profiles integer NOT NULL,
    max_storage_bytes bigint NOT NULL,
    max_case_studies integer NOT NULL,
    max_shares integer NOT NULL,
    current_period_start timestamptz,
    current_period_end timestamptz,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    polar_customer_id text,
    max_documents integer DEFAULT 50 NOT NULL,
    max_dicom_studies integer DEFAULT 5 NOT NULL,
    max_ocr_pages_monthly integer DEFAULT 20 NOT NULL,
    max_voice_note_duration_seconds integer DEFAULT 300 NOT NULL,
    max_case_study_records integer DEFAULT 5 NOT NULL,
    max_voice_notes integer DEFAULT 10 NOT NULL,
    max_medications integer DEFAULT 50 NOT NULL,
    downgraded_at timestamptz,
    CONSTRAINT subscriptions_pkey PRIMARY KEY (id),
    CONSTRAINT subscriptions_user_id_key UNIQUE (user_id),
    CONSTRAINT subscriptions_limits_positive CHECK (max_profiles > 0 AND max_storage_bytes > 0 AND max_case_studies > 0 AND max_shares > 0)
);
COMMENT ON TABLE public.subscriptions IS 'User subscription tier and resource limits';
COMMENT ON COLUMN public.subscriptions.polar_customer_id IS 'Polar.sh customer ID for portal access';
COMMENT ON COLUMN public.subscriptions.max_documents IS 'Maximum number of document uploads';
COMMENT ON COLUMN public.subscriptions.max_dicom_studies IS 'Maximum number of DICOM imaging studies';
COMMENT ON COLUMN public.subscriptions.max_ocr_pages_monthly IS 'Maximum OCR pages per month';
COMMENT ON COLUMN public.subscriptions.max_voice_note_duration_seconds IS 'Maximum duration per voice recording in seconds';
COMMENT ON COLUMN public.subscriptions.max_case_study_records IS 'Maximum records per case study';
COMMENT ON COLUMN public.subscriptions.max_voice_notes IS 'Maximum number of voice notes';
COMMENT ON COLUMN public.subscriptions.max_medications IS 'Maximum number of medications';
COMMENT ON COLUMN public.subscriptions.downgraded_at IS 'Timestamp when the user was downgraded to free tier. Used for 30-day share grace period. Cleared on re-upgrade.';

CREATE INDEX idx_subscriptions_user_id ON public.subscriptions USING btree (user_id);
CREATE INDEX idx_subscriptions_status ON public.subscriptions USING btree (status);
CREATE INDEX idx_subscriptions_polar_id ON public.subscriptions USING btree (polar_subscription_id) WHERE (polar_subscription_id IS NOT NULL);
CREATE INDEX idx_subscriptions_polar_customer_id ON public.subscriptions USING btree (polar_customer_id) WHERE (polar_customer_id IS NOT NULL);

-- =============================================================================
-- AI CREDITS & TRANSACTIONS
-- =============================================================================

CREATE TABLE public.ai_credits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    credits_remaining integer DEFAULT 0 NOT NULL,
    credits_monthly_allocation integer NOT NULL,
    period_start timestamptz NOT NULL,
    period_end timestamptz NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT ai_credits_pkey PRIMARY KEY (id),
    CONSTRAINT ai_credits_remaining_non_negative CHECK (credits_remaining >= 0),
    CONSTRAINT ai_credits_allocation_positive CHECK (credits_monthly_allocation > 0),
    CONSTRAINT ai_credits_period_order CHECK (period_start < period_end)
);
COMMENT ON TABLE public.ai_credits IS 'Monthly AI credit allocation and balance';

CREATE INDEX idx_ai_credits_user_id ON public.ai_credits USING btree (user_id);
CREATE INDEX idx_ai_credits_period ON public.ai_credits USING btree (period_start, period_end);

CREATE TABLE public.ai_credit_transactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    credits_used integer NOT NULL,
    operation text NOT NULL,
    reference_type text,
    reference_id uuid,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT ai_credit_transactions_pkey PRIMARY KEY (id),
    CONSTRAINT ai_credit_transactions_credits_positive CHECK (credits_used > 0)
);
COMMENT ON TABLE public.ai_credit_transactions IS 'Log of AI credit usage';

CREATE INDEX idx_ai_credit_transactions_user_id ON public.ai_credit_transactions USING btree (user_id);
CREATE INDEX idx_ai_credit_transactions_operation ON public.ai_credit_transactions USING btree (operation);
CREATE INDEX idx_ai_credit_transactions_created_at ON public.ai_credit_transactions USING btree (created_at DESC);

-- =============================================================================
-- STORAGE USAGE
-- =============================================================================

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

-- =============================================================================
-- NOTIFICATIONS
-- =============================================================================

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

-- =============================================================================
-- PROCESSING JOBS
-- =============================================================================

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

-- =============================================================================
-- AUDIT LOGS
-- =============================================================================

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

-- =============================================================================
-- VOICE NOTES
-- =============================================================================

CREATE TABLE public.voice_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    profile_id uuid NOT NULL,
    created_by_user_id uuid NOT NULL,
    title text NOT NULL,
    file_path text NOT NULL,
    duration_seconds integer,
    file_size_bytes bigint,
    mime_type text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT voice_notes_pkey PRIMARY KEY (id)
);
COMMENT ON TABLE public.voice_notes IS 'Voice note recordings attached to profiles';
COMMENT ON COLUMN public.voice_notes.file_path IS 'Storage path in voice-notes bucket';
COMMENT ON COLUMN public.voice_notes.duration_seconds IS 'Recording length in seconds';

-- =============================================================================
-- EMAIL 2FA CODES
-- =============================================================================

CREATE TABLE public.email_2fa_codes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    code text NOT NULL,
    expires_at timestamptz NOT NULL,
    used boolean DEFAULT false NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT email_2fa_codes_pkey PRIMARY KEY (id)
);

CREATE INDEX idx_email_2fa_codes_user_id ON public.email_2fa_codes USING btree (user_id);

-- =============================================================================
-- FOREIGN KEYS
-- =============================================================================

-- users → profiles (circular, deferred via SET NULL)
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_active_profile_fk FOREIGN KEY (active_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- profiles → users
ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- documents → profiles
ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- imaging_studies → profiles
ALTER TABLE ONLY public.imaging_studies
    ADD CONSTRAINT imaging_studies_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- imaging_series → imaging_studies
ALTER TABLE ONLY public.imaging_series
    ADD CONSTRAINT imaging_series_study_id_fkey FOREIGN KEY (study_id) REFERENCES public.imaging_studies(id) ON DELETE CASCADE;

-- imaging_instances → imaging_series
ALTER TABLE ONLY public.imaging_instances
    ADD CONSTRAINT imaging_instances_series_id_fkey FOREIGN KEY (series_id) REFERENCES public.imaging_series(id) ON DELETE CASCADE;

-- lab_results → documents, profiles
ALTER TABLE ONLY public.lab_results
    ADD CONSTRAINT lab_results_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.lab_results
    ADD CONSTRAINT lab_results_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- vital_signs → profiles, documents
ALTER TABLE ONLY public.vital_signs
    ADD CONSTRAINT vital_signs_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.vital_signs
    ADD CONSTRAINT vital_signs_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE SET NULL;

-- case_studies → profiles, users, voice_notes
ALTER TABLE ONLY public.case_studies
    ADD CONSTRAINT case_studies_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_studies
    ADD CONSTRAINT case_studies_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_studies
    ADD CONSTRAINT case_studies_voice_note_id_fkey FOREIGN KEY (voice_note_id) REFERENCES public.voice_notes(id) ON DELETE SET NULL;

-- case_study_items → case_studies, documents, imaging_studies, medications, self
ALTER TABLE ONLY public.case_study_items
    ADD CONSTRAINT case_study_items_case_study_id_fkey FOREIGN KEY (case_study_id) REFERENCES public.case_studies(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_study_items
    ADD CONSTRAINT case_study_items_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_study_items
    ADD CONSTRAINT case_study_items_imaging_study_id_fkey FOREIGN KEY (imaging_study_id) REFERENCES public.imaging_studies(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_study_items
    ADD CONSTRAINT case_study_items_medication_id_fkey FOREIGN KEY (medication_id) REFERENCES public.medications(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_study_items
    ADD CONSTRAINT case_study_items_linked_imaging_item_id_fkey FOREIGN KEY (linked_imaging_item_id) REFERENCES public.case_study_items(id) ON DELETE SET NULL;

-- shares → case_studies
ALTER TABLE ONLY public.shares
    ADD CONSTRAINT shares_case_study_id_fkey FOREIGN KEY (case_study_id) REFERENCES public.case_studies(id) ON DELETE CASCADE;

-- share_access_logs → shares
ALTER TABLE ONLY public.share_access_logs
    ADD CONSTRAINT share_access_logs_share_id_fkey FOREIGN KEY (share_id) REFERENCES public.shares(id) ON DELETE CASCADE;

-- share_export_jobs → shares
ALTER TABLE ONLY public.share_export_jobs
    ADD CONSTRAINT share_export_jobs_share_id_fkey FOREIGN KEY (share_id) REFERENCES public.shares(id) ON DELETE CASCADE;

-- medications → profiles, documents, imaging_studies
ALTER TABLE ONLY public.medications
    ADD CONSTRAINT medications_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.medications
    ADD CONSTRAINT medications_prescription_document_id_fkey FOREIGN KEY (prescription_document_id) REFERENCES public.documents(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.medications
    ADD CONSTRAINT medications_related_imaging_id_fkey FOREIGN KEY (related_imaging_id) REFERENCES public.imaging_studies(id) ON DELETE SET NULL;

-- subscriptions → users
ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- ai_credits → users
ALTER TABLE ONLY public.ai_credits
    ADD CONSTRAINT ai_credits_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- ai_credit_transactions → users
ALTER TABLE ONLY public.ai_credit_transactions
    ADD CONSTRAINT ai_credit_transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- storage_usage → users
ALTER TABLE ONLY public.storage_usage
    ADD CONSTRAINT storage_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- notifications → users
ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- processing_jobs → documents, imaging_studies
ALTER TABLE ONLY public.processing_jobs
    ADD CONSTRAINT processing_jobs_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.processing_jobs
    ADD CONSTRAINT processing_jobs_imaging_study_id_fkey FOREIGN KEY (imaging_study_id) REFERENCES public.imaging_studies(id) ON DELETE CASCADE;

-- audit_logs → users
ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

-- voice_notes → profiles, users
ALTER TABLE ONLY public.voice_notes
    ADD CONSTRAINT voice_notes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.voice_notes
    ADD CONSTRAINT voice_notes_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- email_2fa_codes → users
ALTER TABLE ONLY public.email_2fa_codes
    ADD CONSTRAINT email_2fa_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
