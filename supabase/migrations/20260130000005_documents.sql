-- Migration: 00005_documents.sql
-- Purpose: Create documents table (uploaded health files)
-- Layer: Core (Portable PostgreSQL)

CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    file_format document_format NOT NULL,
    document_date DATE,
    hospital_name TEXT,
    doctor_name TEXT,
    notes TEXT NOT NULL DEFAULT '',
    tags TEXT[] NOT NULL DEFAULT '{}',
    processing_status processing_status NOT NULL DEFAULT 'pending',
    extracted_text TEXT,
    ai_summary TEXT,
    thumbnail_path TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Constraints
    CONSTRAINT documents_title_length CHECK (char_length(title) BETWEEN 1 AND 255),
    CONSTRAINT documents_file_size_valid CHECK (file_size_bytes > 0 AND file_size_bytes <= 52428800) -- 50MB max
);

-- Indexes for common queries
CREATE INDEX idx_documents_profile_id ON documents(profile_id);
CREATE INDEX idx_documents_processing_status ON documents(processing_status);
CREATE INDEX idx_documents_document_date ON documents(document_date DESC NULLS LAST);
CREATE INDEX idx_documents_tags ON documents USING GIN(tags);

COMMENT ON TABLE documents IS 'Uploaded file (PDF/JPG/PNG) containing health information';
COMMENT ON COLUMN documents.file_path IS 'Storage path in format: {user_id}/{profile_id}/{doc_id}.{ext}';
COMMENT ON COLUMN documents.processing_status IS 'AI/OCR processing state';
COMMENT ON COLUMN documents.extracted_text IS 'OCR extracted text content';
COMMENT ON COLUMN documents.ai_summary IS 'AI-generated summary of the document';
