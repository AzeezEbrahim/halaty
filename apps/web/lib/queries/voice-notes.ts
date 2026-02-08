/**
 * Voice Note Queries
 *
 * Server-side queries for fetching voice note data.
 */

import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';

export type VoiceNote = Tables<'voice_notes'>;

/**
 * Get all voice notes for a profile, ordered by created_at desc.
 */
export async function getVoiceNotes(profileId: string, options?: { limit?: number }): Promise<VoiceNote[]> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from('voice_notes')
    .select('*')
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false });

  if (options?.limit) {
    query = query.limit(options.limit);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching voice notes:', error);
    return [];
  }

  return (data ?? []) as VoiceNote[];
}

/**
 * Get a single voice note by ID.
 */
export async function getVoiceNote(voiceNoteId: string): Promise<VoiceNote | null> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('voice_notes')
    .select('*')
    .eq('id', voiceNoteId)
    .single();

  if (error) {
    console.error('Error fetching voice note:', error);
    return null;
  }

  return data as VoiceNote | null;
}

/**
 * Get a voice note with a signed URL for playback.
 */
export async function getVoiceNoteWithUrl(
  voiceNoteId: string
): Promise<{ voiceNote: VoiceNote; signedUrl: string } | null> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('voice_notes')
    .select('*')
    .eq('id', voiceNoteId)
    .single();

  if (error || !data) {
    console.error('Error fetching voice note:', error);
    return null;
  }

  const voiceNote = data as VoiceNote;

  const { data: urlData } = await supabase.storage
    .from('voice-notes')
    .createSignedUrl(voiceNote.file_path, 3600);

  return {
    voiceNote,
    signedUrl: urlData?.signedUrl ?? '',
  };
}
