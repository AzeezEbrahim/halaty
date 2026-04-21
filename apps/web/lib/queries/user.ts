/**
 * User Queries
 *
 * Server-side queries for fetching user data.
 * These queries run on the server and use the authenticated Supabase client.
 */

import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';

export type User = Tables<'users'>;
export type Profile = Tables<'profiles'>;
export type Subscription = Tables<'subscriptions'>;

export interface CurrentUser {
  user: User;
  activeProfile: Profile | null;
  subscription: Subscription | null;
}

/**
 * Get the current authenticated user with their active profile and subscription.
 *
 * Returns null if not authenticated or user not found.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createServerClient();

  // Get the authenticated user from Supabase Auth
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return null;
  }

  // Fetch user record from our users table using external_auth_id
  const { data: userData, error: userError } = await supabase
    .from('users')
    .select('*')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !userData) {
    return null;
  }

  const user: User = userData;

  // Fetch active profile if set
  let activeProfile: Profile | null = null;
  if (user.active_profile_id) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.active_profile_id)
      .single();

    activeProfile = profile;
  }

  // Fetch subscription
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', user.id)
    .single();

  return {
    user,
    activeProfile,
    subscription,
  };
}

/**
 * Safely get the authenticated user without throwing errors.
 * Returns the auth user or null if not authenticated.
 */
export async function getSafeAuthUser() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/**
 * Get the internal user ID from an external auth ID.
 *
 * This is the most common lookup in the codebase (~47 occurrences).
 * Returns null if the user is not found.
 */
export async function getInternalUserId(externalAuthId: string): Promise<string | null> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', externalAuthId)
    .single();

  if (error || !data) return null;
  return (data as { id: string }).id;
}

/**
 * Check if the user can add more profiles based on their subscription limit.
 */
export async function checkProfileLimit(userId: string): Promise<boolean> {
  // Uses admin client because check_profile_limit is service_role-only (90_ai_grants.sql)
  const { createAdminClient } = await import('@workspace/supabase/server');
  const supabase = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)('check_profile_limit', {
    user_uuid: userId,
  });

  if (error) {
    console.error('Error checking profile limit:', error);
    return false;
  }

  return data ?? false;
}
