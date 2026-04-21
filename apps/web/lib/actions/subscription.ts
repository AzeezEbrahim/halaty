'use server';

/**
 * Subscription Actions
 *
 * Server actions for managing user subscriptions.
 */

import { createServerClient } from '@workspace/supabase/server';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@workspace/types/schemas';
import type { SubscriptionTier } from '@workspace/types/subscription';

/**
 * Update subscription tier and limits.
 * DEV ONLY: In production, subscriptions are managed via Whop webhooks.
 */
export async function updateSubscriptionTier(
  tier: SubscriptionTier
): Promise<ActionResult<void>> {
  if (process.env.ALLOW_DEV_SUBSCRIPTION_OVERRIDE !== 'true') {
    return {
      success: false,
      error: { _form: ['Subscription changes are managed through Whop. Use the billing page to change your plan.'] },
    };
  }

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

  // Resolve internal user id via DB helper
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userId, error: userError } = await (supabase.rpc as any)(
    'get_current_user_id'
  );

  if (userError || !userId) {
    return {
      success: false,
      error: { _form: ['User not found'] },
    };
  }

  // Get tier limits from database function
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: limitsRows, error: limitsError } = await (supabase.rpc as any)(
    'get_tier_limits',
    { tier_name: tier }
  );

  const limits = Array.isArray(limitsRows) ? limitsRows[0] : limitsRows;
  if (limitsError || !limits) {
    return {
      success: false,
      error: { _form: ['Failed to load subscription limits'] },
    };
  }

  // Update subscription with new tier and limits
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('subscriptions')
    .update({
      tier,
      max_profiles: limits.max_profiles,
      max_storage_bytes: limits.max_storage_bytes,
      max_case_studies: limits.max_case_studies,
      max_shares: limits.max_shares,
      max_documents: limits.max_documents,
      max_dicom_studies: limits.max_dicom_studies,
      max_ocr_pages_monthly: limits.max_ocr_pages_monthly,
      max_voice_note_duration_seconds: limits.max_voice_note_duration_seconds,
      max_case_study_records: limits.max_case_study_records,
      max_voice_notes: limits.max_voice_notes,
      max_medications: limits.max_medications,
    })
    .eq('user_id', userId);

  if (updateError) {
    console.error('Error updating subscription:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update subscription. Please try again.'] },
    };
  }

  // Update AI credits: adjust remaining proportionally to the allocation change
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: currentCredits } = await (supabase as any)
    .from('ai_credits')
    .select('credits_remaining, credits_monthly_allocation')
    .eq('user_id', userId)
    .gte('period_end', new Date().toISOString())
    .order('period_start', { ascending: false })
    .limit(1)
    .single();

  if (currentCredits) {
    const oldAllocation = currentCredits.credits_monthly_allocation ?? 0;
    const oldRemaining = currentCredits.credits_remaining ?? 0;
    const creditsUsed = Math.max(0, oldAllocation - oldRemaining);
    const newRemaining = Math.max(0, limits.ai_credits_monthly - creditsUsed);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('ai_credits')
      .update({
        credits_monthly_allocation: limits.ai_credits_monthly,
        credits_remaining: newRemaining,
      })
      .eq('user_id', userId)
      .gte('period_end', new Date().toISOString());
  }

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/settings/subscriptions');
  return { success: true };
}
