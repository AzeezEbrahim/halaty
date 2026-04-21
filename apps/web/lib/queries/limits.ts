/**
 * Limit Check Queries
 *
 * Reusable functions to check subscription limits before creating records.
 * Each record type has its own dedicated check function.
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
 * Helper: Get internal user ID and profile IDs for an auth user.
 */
async function getUserContext(authUserId: string) {
  const supabase = await createServerClient();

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

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profiles } = await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('user_id', user.id);

  return {
    supabase,
    internalUserId: user.id as string,
    profileIds: (profiles ?? []).map((p: { id: string }) => p.id) as string[],
  };
}

/**
 * Check if the user can add more documents.
 */
export async function checkDocumentLimit(authUserId: string): Promise<LimitCheckResult> {
  const ctx = await getUserContext(authUserId);
  if (!ctx) return { allowed: false, current: 0, max: 0 };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (ctx.supabase as any)
    .from('subscriptions')
    .select('max_documents')
    .eq('user_id', ctx.internalUserId)
    .single();

  if (!subscription) return { allowed: false, current: 0, max: 0 };

  if (ctx.profileIds.length === 0) {
    return { allowed: true, current: 0, max: subscription.max_documents };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { count } = await (ctx.supabase as any)
    .from('documents')
    .select('*', { count: 'exact', head: true })
    .in('profile_id', ctx.profileIds);

  const current = count ?? 0;
  return { allowed: current < subscription.max_documents, current, max: subscription.max_documents };
}

/**
 * Check if the user can add more imaging studies.
 */
export async function checkImagingLimit(authUserId: string): Promise<LimitCheckResult> {
  const ctx = await getUserContext(authUserId);
  if (!ctx) return { allowed: false, current: 0, max: 0 };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (ctx.supabase as any)
    .from('subscriptions')
    .select('max_dicom_studies')
    .eq('user_id', ctx.internalUserId)
    .single();

  if (!subscription) return { allowed: false, current: 0, max: 0 };

  if (ctx.profileIds.length === 0) {
    return { allowed: true, current: 0, max: subscription.max_dicom_studies };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { count } = await (ctx.supabase as any)
    .from('imaging_studies')
    .select('*', { count: 'exact', head: true })
    .in('profile_id', ctx.profileIds);

  const current = count ?? 0;
  return { allowed: current < subscription.max_dicom_studies, current, max: subscription.max_dicom_studies };
}

/**
 * Check if the user can add more voice notes.
 */
export async function checkVoiceNoteLimit(authUserId: string): Promise<LimitCheckResult> {
  const ctx = await getUserContext(authUserId);
  if (!ctx) return { allowed: false, current: 0, max: 0 };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (ctx.supabase as any)
    .from('subscriptions')
    .select('max_voice_notes')
    .eq('user_id', ctx.internalUserId)
    .single();

  if (!subscription) return { allowed: false, current: 0, max: 0 };

  if (ctx.profileIds.length === 0) {
    return { allowed: true, current: 0, max: subscription.max_voice_notes };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { count } = await (ctx.supabase as any)
    .from('voice_notes')
    .select('*', { count: 'exact', head: true })
    .in('profile_id', ctx.profileIds);

  const current = count ?? 0;
  return { allowed: current < subscription.max_voice_notes, current, max: subscription.max_voice_notes };
}

/**
 * Check if the user can add more medications.
 */
export async function checkMedicationLimit(authUserId: string): Promise<LimitCheckResult> {
  const ctx = await getUserContext(authUserId);
  if (!ctx) return { allowed: false, current: 0, max: 0 };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (ctx.supabase as any)
    .from('subscriptions')
    .select('max_medications')
    .eq('user_id', ctx.internalUserId)
    .single();

  if (!subscription) return { allowed: false, current: 0, max: 0 };

  if (ctx.profileIds.length === 0) {
    return { allowed: true, current: 0, max: subscription.max_medications };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { count } = await (ctx.supabase as any)
    .from('medications')
    .select('*', { count: 'exact', head: true })
    .in('profile_id', ctx.profileIds);

  const current = count ?? 0;
  return { allowed: current < subscription.max_medications, current, max: subscription.max_medications };
}

/**
 * Check if a case study can accept more records.
 */
export async function checkCaseStudyRecordLimit(
  authUserId: string,
  caseStudyId: string
): Promise<LimitCheckResult> {
  const ctx = await getUserContext(authUserId);
  if (!ctx) return { allowed: false, current: 0, max: 0 };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (ctx.supabase as any)
    .from('subscriptions')
    .select('max_case_study_records')
    .eq('user_id', ctx.internalUserId)
    .single();

  if (!subscription) return { allowed: false, current: 0, max: 0 };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { count } = await (ctx.supabase as any)
    .from('case_study_items')
    .select('*', { count: 'exact', head: true })
    .eq('case_study_id', caseStudyId);

  const current = count ?? 0;
  return {
    allowed: current < subscription.max_case_study_records,
    current,
    max: subscription.max_case_study_records,
  };
}

/**
 * Check if the user can add more storage.
 */
export async function checkStorageLimit(
  authUserId: string,
  additionalBytes: number = 0
): Promise<StorageLimitCheckResult> {
  // Uses admin client because check_storage_limit is service_role-only (90_ai_grants.sql)
  const { createAdminClient } = await import('@workspace/supabase/server');
  const supabase = await createAdminClient();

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

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: allowed, error: rpcError } = await (supabase.rpc as any)('check_storage_limit', {
    user_uuid: internalUserId,
    additional_bytes: additionalBytes,
  });

  if (rpcError) {
    console.error('Error checking storage limit:', rpcError);
    return { allowed: false, usedBytes: 0, maxBytes: 0 };
  }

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
    maxBytes: Number(subResult.data?.max_storage_bytes ?? 0),
  };
}

/**
 * Check if a specific profile is restricted (read-only) due to being over the profile limit.
 * Server-side equivalent of `isProfileRestricted()` from `lib/utils/over-limit.ts`.
 */
export interface ProfileRestrictionResult {
  restricted: boolean;
  reason?: 'over_profile_limit';
}

export async function checkProfileRestriction(
  authUserId: string,
  profileId: string
): Promise<ProfileRestrictionResult> {
  const ctx = await getUserContext(authUserId);
  if (!ctx) return { restricted: false };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (ctx.supabase as any)
    .from('subscriptions')
    .select('max_profiles')
    .eq('user_id', ctx.internalUserId)
    .single();

  if (!subscription) return { restricted: false };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profiles } = await (ctx.supabase as any)
    .from('profiles')
    .select('id, relationship, created_at')
    .eq('user_id', ctx.internalUserId);

  const allProfiles = (profiles ?? []) as Array<{ id: string; relationship: string; created_at: string }>;

  if (allProfiles.length <= subscription.max_profiles) {
    return { restricted: false };
  }

  // Sort: owner ('self') first, then by creation date ascending
  const sorted = [...allProfiles].sort((a, b) => {
    if (a.relationship === 'self') return -1;
    if (b.relationship === 'self') return 1;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });

  const allowedIds = new Set(sorted.slice(0, subscription.max_profiles).map((p) => p.id));

  if (allowedIds.has(profileId)) {
    return { restricted: false };
  }

  return { restricted: true, reason: 'over_profile_limit' };
}

/**
 * Get a full usage summary for the user (all limit categories).
 * Used by the usage page.
 */
export async function getUserUsageSummary(authUserId: string): Promise<{
  documents: LimitCheckResult;
  imaging: LimitCheckResult;
  voiceNotes: LimitCheckResult;
  medications: LimitCheckResult;
  caseStudies: LimitCheckResult;
  shares: LimitCheckResult;
  profiles: LimitCheckResult;
} | null> {
  const supabase = await createServerClient();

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

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription, error: subError } = await (supabase as any)
    .from('subscriptions')
    .select('max_documents, max_dicom_studies, max_voice_notes, max_medications, max_case_studies, max_shares, max_profiles')
    .eq('user_id', internalUserId)
    .single();

  if (subError || !subscription) {
    console.error('Error fetching subscription:', subError);
    return null;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profiles } = await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('user_id', internalUserId);

  const profileIds = (profiles ?? []).map((p: { id: string }) => p.id);
  const profileCount = profiles?.length ?? 0;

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

  const documentsCount = countQueries[0].count ?? 0;
  const imagingCount = countQueries[1].count ?? 0;
  const voiceNotesCount = countQueries[2].count ?? 0;
  const medicationsCount = countQueries[3].count ?? 0;
  const caseStudiesCount = countQueries[4].count ?? 0;
  const sharesCount = countQueries[5].count ?? 0;

  return {
    documents: {
      allowed: documentsCount < subscription.max_documents,
      current: documentsCount,
      max: subscription.max_documents,
    },
    imaging: {
      allowed: imagingCount < subscription.max_dicom_studies,
      current: imagingCount,
      max: subscription.max_dicom_studies,
    },
    voiceNotes: {
      allowed: voiceNotesCount < subscription.max_voice_notes,
      current: voiceNotesCount,
      max: subscription.max_voice_notes,
    },
    medications: {
      allowed: medicationsCount < subscription.max_medications,
      current: medicationsCount,
      max: subscription.max_medications,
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
