/**
 * Usage Queries
 *
 * Server-side queries for fetching storage and AI credit usage.
 */

import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';

export type StorageUsage = Tables<'storage_usage'>;
export type AiCredits = Tables<'ai_credits'>;

/**
 * Get storage usage for a user.
 */
export async function getStorageUsage(userId: string): Promise<StorageUsage | null> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('storage_usage')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error) {
    console.error('Error fetching storage usage:', error);
    return null;
  }

  return data as StorageUsage | null;
}

/**
 * Get AI credits for a user (current period).
 */
export async function getAiCredits(userId: string): Promise<AiCredits | null> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('ai_credits')
    .select('*')
    .eq('user_id', userId)
    .gte('period_end', new Date().toISOString())
    .order('period_start', { ascending: false })
    .limit(1)
    .single();

  if (error) {
    console.error('Error fetching AI credits:', error);
    return null;
  }

  return data as AiCredits | null;
}
