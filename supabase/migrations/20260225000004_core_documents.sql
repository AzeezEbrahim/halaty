-- ==========================================================================
-- FILE: 11_documents.sql
-- SCHEMA: core
-- DESCRIPTION: Uploaded health documents (PDF, images)
--
-- TABLES: documents
-- DEPENDS ON: 00_extensions, 01_enums
--
-- NOTES:
--   - AI columns (llm_provider, ai_suggestions, ai_metadata) merged from
--     the former 10_ai_service_schema.sql ALTER TABLE
--   - profile_id FK is in 29_foreign_keys.sql
-- ==========================================================================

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
    -- AI pipeline columns
    llm_provider text,
    ai_suggestions jsonb DEFAULT '{}',
    ai_metadata jsonb DEFAULT '{}',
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
COMMENT ON COLUMN public.documents.llm_provider IS 'Which LLM provider processed this document';
COMMENT ON COLUMN public.documents.ai_suggestions IS 'AI prefill suggestions for metadata fields';
COMMENT ON COLUMN public.documents.ai_metadata IS 'Additional AI pipeline metadata';

CREATE INDEX idx_documents_profile_id ON public.documents USING btree (profile_id);
CREATE INDEX idx_documents_document_date ON public.documents USING btree (document_date DESC NULLS LAST);
CREATE INDEX idx_documents_processing_status ON public.documents USING btree (processing_status);
CREATE INDEX idx_documents_tags ON public.documents USING gin (tags);
