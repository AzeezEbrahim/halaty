/**
 * Profile Queries
 *
 * Server-side queries for fetching profile data.
 * These queries run on the server and use the authenticated Supabase client.
 */

import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';

export type Profile = Tables<'profiles'>;

/**
 * Get all profiles for the current user.
 * Profiles are ordered by display_order.
 * If no userId is provided, it will be fetched from the current authenticated user.
 */
export async function getProfiles(userId?: string): Promise<Profile[]> {
  const supabase = await createServerClient();

  // Get userId if not provided
  let resolvedUserId = userId;
  if (!resolvedUserId) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: user } = await (supabase as any)
      .from('users')
      .select('id')
      .single();
    if (!user) {
      console.error('Error fetching user for profiles');
      return [];
    }
    resolvedUserId = user.id;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('profiles')
    .select('*')
    .eq('user_id', resolvedUserId)
    .order('display_order', { ascending: true });

  if (error) {
    console.error('Error fetching profiles:', error);
    return [];
  }

  return (data ?? []) as Profile[];
}

/**
 * Get a single profile by ID.
 * Returns null if not found or user doesn't have access.
 */
export async function getProfile(profileId: string): Promise<Profile | null> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('profiles')
    .select('*')
    .eq('id', profileId)
    .single();

  if (error) {
    console.error('Error fetching profile:', error);
    return null;
  }

  return data as Profile | null;
}

/**
 * Get the active profile for the current user.
 * Returns null if no active profile is set.
 */
export async function getActiveProfile(userId: string): Promise<Profile | null> {
  const supabase = await createServerClient();

  // First get the user's active_profile_id
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: user, error: userError } = await (supabase as any)
    .from('users')
    .select('active_profile_id')
    .eq('id', userId)
    .single();

  if (userError || !user?.active_profile_id) {
    return null;
  }

  // Then fetch the profile
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: profileError } = await (supabase as any)
    .from('profiles')
    .select('*')
    .eq('id', user.active_profile_id)
    .single();

  if (profileError) {
    console.error('Error fetching active profile:', profileError);
    return null;
  }

  return profile as Profile | null;
}

/**
 * Get profile with stats (document counts, etc.)
 */
export interface ProfileWithStats extends Profile {
  documentsCount: number;
  imagingStudiesCount: number;
  medicationsCount: number;
  voiceNotesCount: number;
  caseStudiesCount: number;
}

export async function getProfileWithStats(
  profileId: string
): Promise<ProfileWithStats | null> {
  const supabase = await createServerClient();

  // Get the profile
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: profileError } = await (supabase as any)
    .from('profiles')
    .select('*')
    .eq('id', profileId)
    .single();

  if (profileError || !profile) {
    console.error('Error fetching profile:', profileError);
    return null;
  }

  // Get counts in parallel
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const [documentsResult, imagingResult, medicationsResult, voiceNotesResult, caseStudiesResult] = await Promise.all([
    (supabase as any)
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', profileId),
    (supabase as any)
      .from('imaging_studies')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', profileId),
    (supabase as any)
      .from('medications')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', profileId),
    (supabase as any)
      .from('voice_notes')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', profileId),
    (supabase as any)
      .from('case_studies')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', profileId),
  ]);
  /* eslint-enable @typescript-eslint/no-explicit-any */

  return {
    ...(profile as Profile),
    documentsCount: documentsResult.count ?? 0,
    imagingStudiesCount: imagingResult.count ?? 0,
    medicationsCount: medicationsResult.count ?? 0,
    voiceNotesCount: voiceNotesResult.count ?? 0,
    caseStudiesCount: caseStudiesResult.count ?? 0,
  };
}
