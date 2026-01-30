/**
 * Profile Server Actions & Queries Contract
 *
 * Actions: apps/web/lib/actions/profile.ts
 * Queries: apps/web/lib/queries/profile.ts
 *
 * These are the signatures for profile management operations.
 */

import { z } from 'zod'

// ============================================================================
// Schemas
// ============================================================================

export const createProfileSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(100),
  lastName: z.string().max(100).optional(),
  relationship: z.enum(['spouse', 'child', 'parent', 'sibling', 'other']),
  dateOfBirth: z.string().optional(), // ISO date string
  gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional(),
})

export const updateProfileSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().max(100).optional(),
  dateOfBirth: z.string().optional(),
  gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional(),
  heightCm: z.number().min(0).max(300).optional(),
  weightKg: z.number().min(0).max(500).optional(),
  bloodType: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional(),
  allergies: z.array(z.string()).optional(),
  chronicConditions: z.array(z.string()).optional(),
  importantNotes: z.string().optional(),
})

// ============================================================================
// Types
// ============================================================================

export type CreateProfileInput = z.infer<typeof createProfileSchema>
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>

export type ActionError = {
  [key: string]: string[]
}

export type ActionResult<T = void> =
  | { success: true; data?: T }
  | { success: false; error: ActionError }

export interface Profile {
  id: string
  userId: string
  profileType: 'owner' | 'family_member'
  relationship: 'self' | 'spouse' | 'child' | 'parent' | 'sibling' | 'other'
  firstName: string
  lastName: string | null
  dateOfBirth: string | null
  gender: 'male' | 'female' | 'other' | 'prefer_not_to_say' | null
  avatarUrl: string | null
  avatarColor: string | null
  heightCm: number | null
  weightKg: number | null
  bloodType: string | null
  allergies: string[]
  chronicConditions: string[]
  importantNotes: string | null
  displayOrder: number
  createdAt: string
  updatedAt: string
}

export interface ProfileWithStats extends Profile {
  documentCount: number
  imagingCount: number
  medicationCount: number
}

// ============================================================================
// Query Signatures (apps/web/lib/queries/profile.ts)
// ============================================================================

/**
 * Get all profiles for the current user.
 *
 * Returns profiles ordered by display_order.
 * Includes: owner profile + family member profiles.
 */
export async function getProfiles(): Promise<Profile[]> {
  throw new Error('Contract only')
}

/**
 * Get a single profile by ID.
 *
 * Returns null if not found or not owned by current user.
 */
export async function getProfile(profileId: string): Promise<Profile | null> {
  throw new Error('Contract only')
}

/**
 * Get the current user's active profile.
 *
 * Uses users.active_profile_id to determine which profile is active.
 * Falls back to owner profile if active_profile_id is null.
 */
export async function getActiveProfile(): Promise<Profile | null> {
  throw new Error('Contract only')
}

/**
 * Get profiles with record counts for dashboard display.
 */
export async function getProfilesWithStats(): Promise<ProfileWithStats[]> {
  throw new Error('Contract only')
}

// ============================================================================
// Action Signatures (apps/web/lib/actions/profile.ts)
// ============================================================================

/**
 * Create a new family member profile.
 *
 * Flow:
 * 1. Check subscription tier allows another profile
 * 2. Validate input with createProfileSchema
 * 3. Create profile with profile_type='family_member'
 * 4. Set display_order to max + 1
 * 5. Return new profile or error
 *
 * Error: { _form: ['Profile limit reached. Upgrade to add more.'] }
 */
export async function createProfile(formData: FormData): Promise<ActionResult<Profile>> {
  throw new Error('Contract only')
}

/**
 * Update an existing profile.
 *
 * Flow:
 * 1. Verify profile belongs to current user
 * 2. Validate input with updateProfileSchema
 * 3. Update profile fields
 * 4. Return updated profile or error
 */
export async function updateProfile(
  profileId: string,
  formData: FormData
): Promise<ActionResult<Profile>> {
  throw new Error('Contract only')
}

/**
 * Delete a family member profile.
 *
 * Flow:
 * 1. Verify profile belongs to current user
 * 2. Verify profile is not the owner profile (can't delete self)
 * 3. Delete all associated records (documents, imaging, medications)
 * 4. Delete profile
 * 5. If this was active profile, switch to owner profile
 *
 * Error: { _form: ['Cannot delete your primary profile'] }
 */
export async function deleteProfile(profileId: string): Promise<ActionResult> {
  throw new Error('Contract only')
}

/**
 * Switch the active profile context.
 *
 * Flow:
 * 1. Verify profile belongs to current user
 * 2. Update users.active_profile_id
 * 3. Set cookie 'halaty-active-profile' for quick access
 * 4. Revalidate dashboard path
 */
export async function switchProfile(profileId: string): Promise<ActionResult> {
  throw new Error('Contract only')
}

/**
 * Upload or update profile avatar.
 *
 * Flow:
 * 1. Verify profile belongs to current user
 * 2. Validate file (image type, max 5MB)
 * 3. Delete old avatar if exists
 * 4. Upload new avatar to storage: {auth.uid()}/avatar.{ext}
 * 5. Update profile.avatar_url
 * 6. Return signed URL
 */
export async function uploadAvatar(
  profileId: string,
  formData: FormData
): Promise<ActionResult<{ avatarUrl: string }>> {
  throw new Error('Contract only')
}

/**
 * Remove profile avatar (revert to color placeholder).
 *
 * Flow:
 * 1. Verify profile belongs to current user
 * 2. Delete avatar from storage
 * 3. Set profile.avatar_url to null
 */
export async function removeAvatar(profileId: string): Promise<ActionResult> {
  throw new Error('Contract only')
}
