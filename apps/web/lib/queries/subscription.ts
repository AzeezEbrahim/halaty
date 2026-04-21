import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';
import type { SubscriptionTier } from '@workspace/types/subscription';

export type Subscription = Tables<'subscriptions'>;

export interface TierLimitsRow {
  max_profiles: number;
  max_storage_bytes: number;
  max_case_studies: number;
  max_shares: number;
  ai_credits_monthly: number;
  max_documents: number;
  max_dicom_studies: number;
  max_ocr_pages_monthly: number;
  max_voice_note_duration_seconds: number;
  max_case_study_records: number;
  max_voice_notes: number;
  max_medications: number;
}

const SUBSCRIPTION_TIERS = ['free', 'basic', 'family'] satisfies SubscriptionTier[];

export async function getUserSubscription(
  userId: string
): Promise<Subscription | null> {
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error) {
    console.error('Error fetching subscription:', error);
    return null;
  }

  return data;
}

/**
 * Get subscription tier limits from the database helper function.
 */
export async function getTierLimits(): Promise<Record<SubscriptionTier, TierLimitsRow> | null> {
  const supabase = await createServerClient();

  try {
    const entries = await Promise.all(
      SUBSCRIPTION_TIERS.map(async (tier) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data, error } = await (supabase.rpc as any)('get_tier_limits', {
          tier_name: tier,
        });

        const row = Array.isArray(data) ? data[0] : data;
        if (error || !row) {
          throw new Error(`Failed to load limits for tier ${tier}`);
        }

        return [tier, row as TierLimitsRow] as const;
      })
    );

    return Object.fromEntries(entries) as Record<SubscriptionTier, TierLimitsRow>;
  } catch (error) {
    console.error('Error fetching tier limits:', error);
    return null;
  }
}
