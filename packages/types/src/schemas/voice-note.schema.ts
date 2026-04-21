import { z } from 'zod';

// =============================================================================
// Voice Note Schemas
// =============================================================================

/** Schema for creating/updating a voice note title */
export const voiceNoteTitleSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(255, 'Title must be 255 characters or less'),
});

// =============================================================================
// Type Exports
// =============================================================================

export type VoiceNoteTitleInput = z.infer<typeof voiceNoteTitleSchema>;
