/**
 * User Queries Contract
 *
 * Queries: apps/web/lib/queries/user.ts
 *
 * These are the signatures for user data fetching.
 * User mutations are handled via Supabase Auth (see auth.contract.ts).
 */

// ============================================================================
// Types
// ============================================================================

export interface User {
  id: string
  externalAuthId: string
  email: string
  phone: string | null
  status: 'active' | 'suspended' | 'deleted'
  preferredLanguage: 'en' | 'ar'
  preferredTheme: 'light' | 'dark' | 'system'
  activeProfileId: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface UserPreferences {
  preferredLanguage: 'en' | 'ar'
  preferredTheme: 'light' | 'dark' | 'system'
}

export interface UserWithActiveProfile extends User {
  activeProfile: {
    id: string
    firstName: string
    lastName: string | null
    avatarUrl: string | null
    avatarColor: string | null
    profileType: 'owner' | 'family_member'
  } | null
}

export interface Subscription {
  id: string
  userId: string
  tier: 'free' | 'basic' | 'family'
  status: 'active' | 'cancelled' | 'past_due' | 'trialing'
  profileLimit: number
  storageLimitBytes: number
  aiCreditsMonthly: number
  currentPeriodStart: string
  currentPeriodEnd: string
  createdAt: string
  updatedAt: string
}

export interface UserWithSubscription extends User {
  subscription: Subscription | null
}

// ============================================================================
// Query Signatures (apps/web/lib/queries/user.ts)
// ============================================================================

/**
 * Get the current authenticated user.
 *
 * Flow:
 * 1. Get Supabase auth user
 * 2. Query users table by external_auth_id
 * 3. Return user or null if not authenticated
 *
 * Note: RLS ensures only the current user's record is returned.
 */
export async function getCurrentUser(): Promise<User | null> {
  throw new Error('Contract only')
}

/**
 * Get the current user with their active profile.
 *
 * Joins users with profiles to get active profile data.
 * Used for dashboard header, navbar, etc.
 */
export async function getCurrentUserWithProfile(): Promise<UserWithActiveProfile | null> {
  throw new Error('Contract only')
}

/**
 * Get the current user's preferences.
 *
 * Returns just language and theme settings.
 * Used for settings page and theme provider.
 */
export async function getUserPreferences(): Promise<UserPreferences | null> {
  throw new Error('Contract only')
}

/**
 * Get the current user's subscription.
 *
 * Returns subscription tier, limits, and status.
 * Used for checking profile limits, storage limits, etc.
 */
export async function getUserSubscription(): Promise<Subscription | null> {
  throw new Error('Contract only')
}

/**
 * Get the current user with subscription.
 *
 * Joins users with subscriptions.
 * Used for settings/subscription page.
 */
export async function getCurrentUserWithSubscription(): Promise<UserWithSubscription | null> {
  throw new Error('Contract only')
}

/**
 * Check if user can create another profile.
 *
 * Flow:
 * 1. Get subscription profile limit
 * 2. Count existing profiles
 * 3. Return { canCreate: boolean, remaining: number, limit: number }
 */
export async function checkProfileLimit(): Promise<{
  canCreate: boolean
  remaining: number
  limit: number
}> {
  throw new Error('Contract only')
}

/**
 * Check storage usage for the current user.
 *
 * Flow:
 * 1. Get subscription storage limit
 * 2. Sum file sizes from documents and imaging
 * 3. Return { usedBytes, limitBytes, remainingBytes, percentUsed }
 */
export async function checkStorageUsage(): Promise<{
  usedBytes: number
  limitBytes: number
  remainingBytes: number
  percentUsed: number
}> {
  throw new Error('Contract only')
}

// ============================================================================
// Server Action for Preferences (apps/web/lib/actions/user.ts)
// ============================================================================

import { z } from 'zod'

export const updatePreferencesSchema = z.object({
  preferredLanguage: z.enum(['en', 'ar']).optional(),
  preferredTheme: z.enum(['light', 'dark', 'system']).optional(),
})

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>

export type ActionError = {
  [key: string]: string[]
}

export type ActionResult<T = void> =
  | { success: true; data?: T }
  | { success: false; error: ActionError }

/**
 * Update user preferences.
 *
 * Flow:
 * 1. Validate input with updatePreferencesSchema
 * 2. Update users table
 * 3. Return updated preferences
 */
export async function updatePreferences(
  formData: FormData
): Promise<ActionResult<UserPreferences>> {
  throw new Error('Contract only')
}
