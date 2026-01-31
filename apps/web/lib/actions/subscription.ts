'use server';

/**
 * Subscription Actions
 *
 * Server actions for managing user subscriptions.
 */

import { createServerClient } from '@workspace/supabase/server';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@workspace/types/schemas';

type SubscriptionTier = 'free' | 'basic' | 'family';

interface TierLimits {
  max_profiles: number;
  max_records: number;
  max_storage_bytes: number;
  max_case_studies: number;
  max_shares: number;
  ai_credits_monthly: number;
}

/**
 * Get the default limits for a subscription tier
 */
function getTierLimits(tier: SubscriptionTier): TierLimits {
  switch (tier) {
    case 'free':
      return {
        max_profiles: 1,
        max_records: 10,
        max_storage_bytes: 104857600, // 100MB
        max_case_studies: 1,
        max_shares: 1,
        ai_credits_monthly: 5,
      };
    case 'basic':
      return {
        max_profiles: 1,
        max_records: 100,
        max_storage_bytes: 10737418240, // 10GB
        max_case_studies: 10,
        max_shares: 10,
        ai_credits_monthly: 50,
      };
    case 'family':
      return {
        max_profiles: 6,
        max_records: 500,
        max_storage_bytes: 53687091200, // 50GB
        max_case_studies: 50,
        max_shares: 50,
        ai_credits_monthly: 200,
      };
    default:
      return getTierLimits('free');
  }
}

/**
 * Update subscription tier and limits.
 * This is for development/testing. In production, this would be handled by Polar.sh webhooks.
 */
export async function updateSubscriptionTier(
  tier: SubscriptionTier
): Promise<ActionResult<void>> {
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to update subscription'] },
    };
  }

  // Get internal user id
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userResult, error: userError } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !userResult) {
    return {
      success: false,
      error: { _form: ['User not found'] },
    };
  }

  const userId = userResult.id as string;
  const limits = getTierLimits(tier);

  // Update subscription with new tier and limits
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('subscriptions')
    .update({
      tier,
      max_profiles: limits.max_profiles,
      max_records: limits.max_records,
      max_storage_bytes: limits.max_storage_bytes,
      max_case_studies: limits.max_case_studies,
      max_shares: limits.max_shares,
    })
    .eq('user_id', userId);

  if (updateError) {
    console.error('Error updating subscription:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update subscription. Please try again.'] },
    };
  }

  // Also update AI credits allocation
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (supabase as any)
    .from('ai_credits')
    .update({
      credits_monthly_allocation: limits.ai_credits_monthly,
    })
    .eq('user_id', userId);

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/settings/subscriptions');
  return { success: true };
}
