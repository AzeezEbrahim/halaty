/**
 * Limit Check Queries
 *
 * Reusable functions to check subscription limits before creating records.
 * Follows the pattern used by checkCaseStudyLimit and checkShareLimit.
 */

import { createServerClient } from '@workspace/supabase/server';

export interface LimitCheckResult {
  allowed: boolean;
  current: number;
  max: number;
}

export interface StorageLimitCheckResult {
  allowed: boolean;
  usedBytes: number;
  maxBytes: number;
}

/**
 * Check if the user can add more records (documents + imaging + voice notes + medications).
 * All record types count toward the single `max_records` limit.
 */
export async function checkRecordLimit(authUserId: string): Promise<LimitCheckResult> {
  const supabase = await createServerClient();

  // Get the internal user ID from auth user ID
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: user, error: userError } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUserId)
    .single();

  if (userError || !user) {
    console.error('Error fetching internal user ID:', userError);
    return { allowed: false, current: 0, max: 0 };
  }

  const internalUserId = user.id;

  // Get subscription limits
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription, error: subError } = await (supabase as any)
    .from('subscriptions')
    .select('max_records')
    .eq('user_id', internalUserId)
    .single();

  if (subError || !subscription) {
    console.error('Error fetching subscription:', subError);
    // Deny access when subscription data is unavailable — never grant a fallback allowance
    return { allowed: false, current: 0, max: 0 };
  }

  // Count all record types across all profiles owned by this user
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profiles } = await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('user_id', internalUserId);

  if (!profiles || profiles.length === 0) {
    return { allowed: true, current: 0, max: subscription.max_records };
  }

  const profileIds = profiles.map((p: { id: string }) => p.id);

  // Count documents, imaging studies, voice notes, and medications in parallel
  const [documentsResult, imagingResult, voiceNotesResult, medicationsResult] = await Promise.all([
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from('documents')
      .select('*', { count: 'exact', head: true })
      .in('profile_id', profileIds),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from('imaging_studies')
      .select('*', { count: 'exact', head: true })
      .in('profile_id', profileIds),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from('voice_notes')
      .select('*', { count: 'exact', head: true })
      .in('profile_id', profileIds),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from('medications')
      .select('*', { count: 'exact', head: true })
      .in('profile_id', profileIds),
  ]);

  const current =
    (documentsResult.count ?? 0) +
    (imagingResult.count ?? 0) +
    (voiceNotesResult.count ?? 0) +
    (medicationsResult.count ?? 0);

  const max = subscription.max_records;

  return {
    allowed: current < max,
    current,
    max,
  };
}

/**
 * Check if the user can add more storage.
 * Uses the DB RPC `check_storage_limit` which is the authoritative enforcement.
 */
export async function checkStorageLimit(
  authUserId: string,
  additionalBytes: number = 0
): Promise<StorageLimitCheckResult> {
  const supabase = await createServerClient();

  // Get the internal user ID
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: user, error: userError } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUserId)
    .single();

  if (userError || !user) {
    console.error('Error fetching internal user ID:', userError);
    return { allowed: false, usedBytes: 0, maxBytes: 0 };
  }

  const internalUserId = user.id;

  // Call the DB function for authoritative check
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: allowed, error: rpcError } = await (supabase.rpc as any)('check_storage_limit', {
    user_uuid: internalUserId,
    additional_bytes: additionalBytes,
  });

  if (rpcError) {
    console.error('Error checking storage limit:', rpcError);
    return { allowed: false, usedBytes: 0, maxBytes: 0 };
  }

  // Also fetch usage data for display purposes
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [storageResult, subResult] = await Promise.all([
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from('storage_usage')
      .select('total_bytes')
      .eq('user_id', internalUserId)
      .single(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from('subscriptions')
      .select('max_storage_bytes')
      .eq('user_id', internalUserId)
      .single(),
  ]);

  return {
    allowed: allowed ?? false,
    usedBytes: Number(storageResult.data?.total_bytes ?? 0),
    // Deny storage when subscription data is unavailable — never grant a fallback allowance
    maxBytes: Number(subResult.data?.max_storage_bytes ?? 0),
  };
}

/**
 * Get a full usage summary for the user (all limit categories).
 * Used by the usage page.
 */
export async function getUserUsageSummary(authUserId: string): Promise<{
  records: LimitCheckResult;
  caseStudies: LimitCheckResult;
  shares: LimitCheckResult;
  profiles: LimitCheckResult;
} | null> {
  const supabase = await createServerClient();

  // Get the internal user ID
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: user, error: userError } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUserId)
    .single();

  if (userError || !user) {
    console.error('Error fetching internal user ID:', userError);
    return null;
  }

  const internalUserId = user.id;

  // Get subscription limits
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription, error: subError } = await (supabase as any)
    .from('subscriptions')
    .select('max_records, max_case_studies, max_shares, max_profiles')
    .eq('user_id', internalUserId)
    .single();

  if (subError || !subscription) {
    console.error('Error fetching subscription:', subError);
    return null;
  }

  // Get all profiles for this user
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profiles } = await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('user_id', internalUserId);

  const profileIds = (profiles ?? []).map((p: { id: string }) => p.id);
  const profileCount = profiles?.length ?? 0;

  // Count all record types, case studies, and shares in parallel
  const countQueries = profileIds.length > 0
    ? await Promise.all([
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any).from('documents').select('*', { count: 'exact', head: true }).in('profile_id', profileIds),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any).from('imaging_studies').select('*', { count: 'exact', head: true }).in('profile_id', profileIds),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any).from('voice_notes').select('*', { count: 'exact', head: true }).in('profile_id', profileIds),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any).from('medications').select('*', { count: 'exact', head: true }).in('profile_id', profileIds),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any).from('case_studies').select('*', { count: 'exact', head: true }).eq('created_by_user_id', internalUserId),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any).from('shares').select('*', { count: 'exact', head: true })
          .in('case_study_id',
            // Get case study IDs for shares count
            (await (supabase as any).from('case_studies').select('id').eq('created_by_user_id', internalUserId)).data?.map((cs: { id: string }) => cs.id) ?? []
          )
          .eq('status', 'active'),
      ])
    : [
        { count: 0 }, { count: 0 }, { count: 0 }, { count: 0 },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any).from('case_studies').select('*', { count: 'exact', head: true }).eq('created_by_user_id', internalUserId),
        { count: 0 },
      ];

  const recordsCount =
    (countQueries[0].count ?? 0) +
    (countQueries[1].count ?? 0) +
    (countQueries[2].count ?? 0) +
    (countQueries[3].count ?? 0);

  const caseStudiesCount = countQueries[4].count ?? 0;
  const sharesCount = countQueries[5].count ?? 0;

  return {
    records: {
      allowed: recordsCount < subscription.max_records,
      current: recordsCount,
      max: subscription.max_records,
    },
    caseStudies: {
      allowed: caseStudiesCount < subscription.max_case_studies,
      current: caseStudiesCount,
      max: subscription.max_case_studies,
    },
    shares: {
      allowed: sharesCount < subscription.max_shares,
      current: sharesCount,
      max: subscription.max_shares,
    },
    profiles: {
      allowed: profileCount < subscription.max_profiles,
      current: profileCount,
      max: subscription.max_profiles,
    },
  };
}
