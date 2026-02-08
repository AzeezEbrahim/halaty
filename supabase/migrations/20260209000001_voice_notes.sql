-- Migration: 20260209000001_voice_notes.sql
-- Purpose: Voice notes table, case_studies FK, storage bucket + RLS policies
-- Layer: Supabase Overlay (Supabase-specific)

-- =============================================================================
-- Voice Notes Table
-- =============================================================================

CREATE TABLE voice_notes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title           TEXT NOT NULL,
    file_path       TEXT NOT NULL,
    duration_seconds INTEGER,
    file_size_bytes BIGINT,
    mime_type       TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE voice_notes ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE voice_notes IS 'Voice note recordings attached to profiles';
COMMENT ON COLUMN voice_notes.file_path IS 'Storage path in voice-notes bucket';
COMMENT ON COLUMN voice_notes.duration_seconds IS 'Recording length in seconds';

-- Trigger for updated_at
CREATE TRIGGER set_voice_notes_updated_at
    BEFORE UPDATE ON voice_notes
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- Voice Notes RLS Policies
-- =============================================================================

CREATE POLICY "Users can view own voice notes"
    ON voice_notes FOR SELECT
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create voice notes for own profiles"
    ON voice_notes FOR INSERT
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own voice notes"
    ON voice_notes FOR UPDATE
    USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own voice notes"
    ON voice_notes FOR DELETE
    USING (auth_owns_profile(profile_id));

CREATE POLICY "Service role has full access to voice notes"
    ON voice_notes FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');

-- =============================================================================
-- Add voice_note_id FK to case_studies
-- =============================================================================

ALTER TABLE case_studies
    ADD COLUMN voice_note_id UUID REFERENCES voice_notes(id) ON DELETE SET NULL;

COMMENT ON COLUMN case_studies.voice_note_id IS 'Optional voice note attached to this case study';

-- =============================================================================
-- Voice Notes Storage Bucket
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'voice-notes',
    'voice-notes',
    false,
    26214400, -- 25MB
    ARRAY[
        'audio/webm',
        'audio/mp4',
        'audio/mpeg',
        'audio/ogg',
        'audio/wav',
        'audio/x-m4a',
        'audio/aac'
    ]
)
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- Voice Notes Storage Policies
-- =============================================================================

-- Path pattern: {user_id}/{profile_id}/voice-notes/{voice_note_id}.{ext}

CREATE POLICY "Users can view own voice notes files"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'voice-notes'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can upload own voice notes files"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'voice-notes'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can update own voice notes files"
    ON storage.objects FOR UPDATE
    USING (
        bucket_id = 'voice-notes'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete own voice notes files"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'voice-notes'
        AND auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );
