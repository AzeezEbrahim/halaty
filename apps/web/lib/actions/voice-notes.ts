'use server';

/**
 * Voice Notes Actions
 *
 * Server actions for managing voice notes.
 */

import { createServerClient } from '@workspace/supabase/server';
import { requireVerifiedUser } from '@/lib/auth/require-verified-user';
import { voiceNoteTitleSchema } from '@workspace/types/schemas';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@workspace/types/schemas';
import {
  VOICE_NOTE_ALLOWED_MIME_TYPES,
  VOICE_NOTE_MAX_SIZE_BYTES,
} from '@/lib/storage/constraints';
import { getHumanReadableLimit, STORAGE_BUCKETS, getVoiceNotePath } from '@workspace/supabase/storage';
import { updateStorageUsageForCurrentUser } from '@/lib/storage/usage';
import { getSafeAuthUser } from '@/lib/queries/user';
import { checkVoiceNoteLimit, checkStorageLimit, checkProfileRestriction } from '@/lib/queries/limits';

type VoiceNoteActionResult = ActionResult<{ voiceNoteId: string }>;

/**
 * Create a new voice note (metadata + file upload).
 */
export async function createVoiceNote(
  formData: FormData
): Promise<VoiceNoteActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const authUser = await getSafeAuthUser();
  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to create a voice note'] },
    };
  }

  // Get internal user ID
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: internalUser, error: userError } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const profileId = formData.get('profileId') as string;
  const rawTitle = formData.get('title') as string;
  const durationSeconds = formData.get('durationSeconds')
    ? Number(formData.get('durationSeconds'))
    : null;
  const file = formData.get('file') as File | null;

  // Validate title
  const titleResult = voiceNoteTitleSchema.safeParse({ title: rawTitle });
  if (!titleResult.success) {
    const errors = titleResult.error.flatten();
    return {
      success: false,
      error: errors.fieldErrors.title
        ? { title: errors.fieldErrors.title }
        : { _form: ['Invalid title'] },
    };
  }

  // Validate profile ownership
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: profileError } = await (supabase as any)
    .from('profiles')
    .select('user_id')
    .eq('id', profileId)
    .single();

  if (profileError || !profile || profile.user_id !== internalUser.id) {
    return {
      success: false,
      error: { _form: ['Profile not found or you do not have access'] },
    };
  }

  // Check profile restriction
  const restriction = await checkProfileRestriction(authUser.id, profileId);
  if (restriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  if (!file || file.size === 0) {
    return {
      success: false,
      error: { _form: ['No audio file provided'] },
    };
  }

  // Validate file type
  if (!(VOICE_NOTE_ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
    return {
      success: false,
      error: { _form: ['Invalid audio format. Supported: WebM, MP4, MP3, OGG, WAV, M4A, AAC.'] },
    };
  }

  // Validate file size
  if (file.size > VOICE_NOTE_MAX_SIZE_BYTES) {
    return {
      success: false,
      error: {
        _form: [
          `File too large. Maximum size is ${getHumanReadableLimit(STORAGE_BUCKETS.VOICE_NOTES)}.`,
        ],
      },
    };
  }

  // Check voice note limit
  const limitCheck = await checkVoiceNoteLimit(authUser.id);
  if (!limitCheck.allowed) {
    return {
      success: false,
      error: { _form: [`Voice note limit reached (${limitCheck.current}/${limitCheck.max}). Upgrade your plan to add more voice notes.`] },
    };
  }

  // Check voice note duration limit
  if (durationSeconds !== null && durationSeconds > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: sub } = await (supabase as any)
      .from('subscriptions')
      .select('max_voice_note_duration_seconds')
      .eq('user_id', internalUser.id)
      .single();

    if (sub && sub.max_voice_note_duration_seconds && durationSeconds > sub.max_voice_note_duration_seconds) {
      return {
        success: false,
        error: { _form: [`Voice note too long (${Math.round(durationSeconds)}s). Maximum duration is ${sub.max_voice_note_duration_seconds}s. Upgrade your plan for longer recordings.`] },
      };
    }
  }

  // Check storage limit
  const storageCheck = await checkStorageLimit(authUser.id, file.size);
  if (!storageCheck.allowed) {
    return {
      success: false,
      error: { _form: ['Storage limit reached. Upgrade your plan for more storage.'] },
    };
  }

  // Generate ID for the voice note
  const voiceNoteId = crypto.randomUUID();

  // Determine extension from file name or mime type
  const fileExt = file.name.split('.').pop() ?? 'webm';
  let storagePath: string;
  try {
    storagePath = getVoiceNotePath(authUser.id, profileId, voiceNoteId, fileExt);
  } catch {
    // Fallback if extension validation fails
    storagePath = `${authUser.id}/${profileId}/voice-notes/${voiceNoteId}.webm`;
  }

  // Upload file
  const { error: uploadError } = await supabase.storage
    .from('voice-notes')
    .upload(storagePath, file, {
      upsert: true,
      contentType: file.type,
    });

  if (uploadError) {
    console.error('Error uploading voice note:', uploadError);
    return {
      success: false,
      error: { _form: ['Failed to upload voice note. Please try again.'] },
    };
  }

  // Insert DB record
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: voiceNote, error: insertError } = await (supabase as any)
    .from('voice_notes')
    .insert({
      id: voiceNoteId,
      profile_id: profileId,
      created_by_user_id: internalUser.id,
      title: titleResult.data.title,
      file_path: storagePath,
      duration_seconds: durationSeconds,
      file_size_bytes: file.size,
      mime_type: file.type,
    })
    .select('id')
    .single();

  if (insertError) {
    // Clean up uploaded file on any insert error
    await supabase.storage.from('voice-notes').remove([storagePath]);

    if (insertError.code === '23505') {
      // Unique constraint violation — return the existing voice note
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: existing } = await (supabase as any)
        .from('voice_notes')
        .select('id')
        .eq('profile_id', profileId)
        .eq('title', titleResult.data.title)
        .single();
      if (existing) {
        revalidatePath('/dashboard/voice-notes');
        return { success: true, data: { voiceNoteId: existing.id } };
      }
    }
    console.error('Error creating voice note:', insertError);
    return {
      success: false,
      error: { _form: [insertError.code === '23505' ? 'A voice note with this title already exists.' : 'Failed to create voice note. Please try again.'] },
    };
  }

  if (!voiceNote) {
    await supabase.storage.from('voice-notes').remove([storagePath]);
    return { success: false, error: { _form: ['Failed to create voice note.'] } };
  }

  await updateStorageUsageForCurrentUser(supabase);

  // Auto-transcribe voice note in background (fire-and-forget)
  import('@/lib/ai/client').then(({ transcribeVoiceNote: transcribe }) => {
    transcribe(voiceNote.id).catch((err) => {
      console.error('Auto-transcription failed:', err);
    });
  });

  revalidatePath('/dashboard/voice-notes');
  return { success: true, data: { voiceNoteId: voiceNote.id } };
}

/**
 * Update a voice note's title.
 */
export async function updateVoiceNoteTitle(
  voiceNoteId: string,
  title: string
): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const authUser = await getSafeAuthUser();
  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in'] },
    };
  }

  const result = voiceNoteTitleSchema.safeParse({ title });
  if (!result.success) {
    return {
      success: false,
      error: { _form: ['Invalid title'] },
    };
  }

  // Verify ownership via RLS (SELECT before UPDATE)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existing, error: fetchError } = await (supabase as any)
    .from('voice_notes')
    .select('id')
    .eq('id', voiceNoteId)
    .single();

  if (fetchError || !existing) {
    return {
      success: false,
      error: { _form: ['Voice note not found'] },
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('voice_notes')
    .update({ title: result.data.title })
    .eq('id', voiceNoteId);

  if (updateError) {
    console.error('Error updating voice note title:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update voice note. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/voice-notes');
  return { success: true };
}

/**
 * Delete a voice note and its storage file.
 */
export async function deleteVoiceNote(voiceNoteId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const authUser = await getSafeAuthUser();
  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in'] },
    };
  }

  // Fetch the voice note to get file_path
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: voiceNote, error: fetchError } = await (supabase as any)
    .from('voice_notes')
    .select('file_path')
    .eq('id', voiceNoteId)
    .single();

  if (fetchError || !voiceNote) {
    return {
      success: false,
      error: { _form: ['Voice note not found'] },
    };
  }

  // Delete storage file
  if (voiceNote.file_path) {
    const { error: storageError } = await supabase.storage
      .from('voice-notes')
      .remove([voiceNote.file_path]);

    if (storageError) {
      console.error('Error deleting voice note file:', storageError);
    }
  }

  // Delete DB record
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: deleteError } = await (supabase as any)
    .from('voice_notes')
    .delete()
    .eq('id', voiceNoteId);

  if (deleteError) {
    console.error('Error deleting voice note:', deleteError);
    return {
      success: false,
      error: { _form: ['Failed to delete voice note. Please try again.'] },
    };
  }

  await updateStorageUsageForCurrentUser(supabase);
  revalidatePath('/dashboard/voice-notes');
  return { success: true };
}

/**
 * Trigger AI transcription for a voice note.
 */
export async function transcribeVoiceNote(
  voiceNoteId: string
): Promise<ActionResult<{ transcript: string }>> {
  await requireVerifiedUser();
  const authUser = await getSafeAuthUser();
  if (!authUser) {
    return { success: false, error: { _form: ['Authentication required.'] } };
  }

  const supabase = await createServerClient();

  // Verify ownership — use authUser.id to check via RLS
  const { data: note } = await supabase
    .from('voice_notes')
    .select('id, profile_id, transcription_status, profiles!inner(user_id)')
    .eq('id', voiceNoteId)
    .single();

  if (!note) {
    return { success: false, error: { _form: ['Voice note not found.'] } };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const noteAny = note as any;
  const profileUserId = noteAny.profiles?.user_id;
  if (profileUserId !== authUser.id) {
    return { success: false, error: { _form: ['Access denied.'] } };
  }

  // Profile ownership already verified via join above
  const profile = { id: noteAny.profile_id };

  if (!profile) {
    return { success: false, error: { _form: ['Access denied.'] } };
  }

  try {
    const { transcribeVoiceNote: transcribe } = await import('@/lib/ai/client');
    const result = await transcribe(voiceNoteId);

    revalidatePath('/dashboard/voice-notes');
    return { success: true, data: { transcript: result.transcript } };
  } catch (err) {
    return {
      success: false,
      error: { _form: [err instanceof Error ? err.message : 'Transcription failed.'] },
    };
  }
}
