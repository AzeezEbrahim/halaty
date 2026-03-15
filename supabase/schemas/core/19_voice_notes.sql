-- ==========================================================================
-- FILE: 19_voice_notes.sql
-- SCHEMA: core
-- DESCRIPTION: Voice note recordings attached to profiles
--
-- TABLES: voice_notes
-- DEPENDS ON: 00_extensions
--
-- NOTES:
--   - Voice notes can be attached to case studies via case_studies.voice_note_id
--   - FKs are in 29_foreign_keys.sql
-- ==========================================================================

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
    CONSTRAINT voice_notes_pkey PRIMARY KEY (id),
    CONSTRAINT voice_notes_profile_title_unique UNIQUE (profile_id, title)
);
COMMENT ON TABLE public.voice_notes IS 'Voice note recordings attached to profiles';
COMMENT ON COLUMN public.voice_notes.file_path IS 'Storage path in voice-notes bucket';
COMMENT ON COLUMN public.voice_notes.duration_seconds IS 'Recording length in seconds';
