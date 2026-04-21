import type { Database } from '@workspace/supabase/types';

// =============================================================================
// Database Row Types
// =============================================================================

type VoiceNotesTable = Database['public']['Tables']['voice_notes'];

/** Full voice note row from database */
export type VoiceNote = VoiceNotesTable['Row'];

/** Fields for inserting a new voice note */
export type VoiceNoteInsert = VoiceNotesTable['Insert'];

/** Fields for updating an existing voice note */
export type VoiceNoteUpdate = VoiceNotesTable['Update'];
