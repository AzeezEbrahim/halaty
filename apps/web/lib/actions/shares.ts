'use server';

/**
 * Shares Actions
 *
 * Server actions for managing shares.
 */

import { createServerClient, createAdminClient } from '@workspace/supabase/server';
import { requireVerifiedUser } from '@/lib/auth/require-verified-user';
import { shareInsertSchema, shareUpdateSchema } from '@workspace/types/schemas';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@workspace/types/schemas';
import { checkShareLimit } from '../queries/shares';
import bcrypt from 'bcryptjs';
import { getSafeAuthUser } from '@/lib/queries/user';
import { geocodeIp } from '@/lib/utils/geocode-ip';
import { checkRateLimit } from '@/lib/rate-limit';

type ShareActionResult = ActionResult<{ shareId: string; shareToken: string; shortCode: string }>;

/**
 * Generate a random URL-safe token.
 */
function generateShareToken(length: number = 32): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let result = '';
  const randomValues = crypto.getRandomValues(new Uint8Array(length));
  for (let i = 0; i < length; i++) {
    result += chars[randomValues[i]! % chars.length];
  }
  return result;
}

// Random portion of a share short_code. 10 chars over a 31-symbol alphabet
// ≈ 49.6 bits of entropy — infeasible to brute-force even when the (public)
// name prefix is known. Combined with the per-IP lookup rate limit
// (lib/share/lookup-guard.ts) this closes the short_code enumeration vector.
const SHARE_SHORT_CODE_LENGTH = 10;

/**
 * Generate a short alphanumeric code.
 */
function generateShortCode(length: number = SHARE_SHORT_CODE_LENGTH): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'; // Exclude confusing chars like 0, o, i, l, 1
  let result = '';
  const randomValues = crypto.getRandomValues(new Uint8Array(length));
  for (let i = 0; i < length; i++) {
    result += chars[randomValues[i]! % chars.length];
  }
  return result;
}

/**
 * Slugify a name for use in share URLs.
 * Converts to lowercase, keeps only alphanumeric chars.
 */
function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, '')
    || '';
}

/**
 * Create a new share for a case study.
 */
export async function createShare(
  caseStudyId: string,
  _prevState: ShareActionResult | null,
  formData: FormData
): Promise<ShareActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to create a share'] },
    };
  }

  // Get internal user ID and active profile from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id, active_profile_id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Fetch profile name for short code prefix
  let namePrefix = '';
  if (internalUser.active_profile_id) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: profile } = await (supabase as any)
      .from('profiles')
      .select('first_name')
      .eq('id', internalUser.active_profile_id)
      .single();
    if (profile?.first_name) {
      namePrefix = slugifyName(profile.first_name);
    }
  }

  // Check limit (passes authUser.id, function handles the lookup internally)
  const limitCheck = await checkShareLimit(authUser.id);
  if (!limitCheck.allowed) {
    return {
      success: false,
      error: {
        _form: [
          `You have reached your share limit (${limitCheck.current}/${limitCheck.max}). Please upgrade your plan.`,
        ],
      },
    };
  }

  // Over-limit case-study gate. Stop the user from creating a share for
  // a case study that exceeds their current tier's per-case-study record
  // cap or whose rank places it outside max_case_studies.
  {
    const { checkCaseStudyShareEligibility } = await import('@/lib/queries/share-eligibility');
    const eligibility = await checkCaseStudyShareEligibility(caseStudyId);
    if (!eligibility.eligible) {
      const message =
        eligibility.reason === 'records_over_limit'
          ? `This case study has too many records for your current plan (${eligibility.itemCount}/${eligibility.maxRecords}). Remove records or upgrade to share it.`
          : `This case study is beyond your current plan limit (${eligibility.maxCaseStudies} case studies allowed). Upgrade or delete older case studies to share it.`;
      return {
        success: false,
        error: { _form: [message] },
      };
    }
  }

  // Verify case study belongs to user
  const { data: caseStudy, error: csError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .select('id')
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId)
    .single();

  if (csError || !caseStudy) {
    return {
      success: false,
      error: { _form: ['Case study not found or you do not have access'] },
    };
  }

  // Parse form data
  const requiresPassword = formData.get('requiresPassword') === 'true';
  const password = formData.get('password');
  const expiresAtRaw = formData.get('expiresAt');
  const sharedVia = (formData.get('sharedVia') as 'link' | 'qr' | 'email') || 'link';

  // Parse expiration
  let expiresAt: string | null = null;
  if (expiresAtRaw && expiresAtRaw !== 'never') {
    expiresAt = String(expiresAtRaw);
  }

  const rawData = {
    caseStudyId,
    requiresPassword,
    password: requiresPassword && password ? String(password) : undefined,
    expiresAt,
    sharedVia,
  };

  // Validate
  const result = shareInsertSchema.safeParse(rawData);
  if (!result.success) {
    const errors = result.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.password) fieldErrors.password = errors.fieldErrors.password;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Hash password if provided
  let passwordHash: string | null = null;
  if (result.data.requiresPassword && result.data.password) {
    passwordHash = await bcrypt.hash(result.data.password, 10);
  }

  // Generate tokens
  const shareToken = generateShareToken(32);
  const randomCode = generateShortCode();
  const shortCode = namePrefix ? `${namePrefix}-${randomCode}` : randomCode;

  // Create share
  const { data: share, error: createError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .insert({
      case_study_id: caseStudyId,
      share_token: shareToken,
      short_code: shortCode,
      requires_password: result.data.requiresPassword,
      password_hash: passwordHash,
      expires_at: result.data.expiresAt,
      shared_via: result.data.sharedVia,
    })
    .select('id, share_token, short_code')
    .single();

  if (createError || !share) {
    console.error('Error creating share:', createError);
    return {
      success: false,
      error: { _form: ['Failed to create share. Please try again.'] },
    };
  }

  // Post-insert deduplication: if concurrent requests created multiple shares
  // for the same case study within 10 seconds, keep only the earliest one.
  const tenSecondsAgo = new Date(Date.now() - 10_000).toISOString();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: duplicates } = await (supabase as any)
    .from('shares')
    .select('id, share_token, short_code, created_at')
    .eq('case_study_id', caseStudyId)
    .gte('created_at', tenSecondsAgo)
    .order('created_at', { ascending: true });

  if (duplicates && duplicates.length > 1) {
    // Keep the first one, delete the rest
    const deleteIds = duplicates.slice(1).map((d: { id: string }) => d.id);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('shares')
      .delete()
      .in('id', deleteIds);

    // Return the kept share
    const kept = duplicates[0];
    revalidatePath('/dashboard/shares');
    revalidatePath(`/dashboard/case-studies/${caseStudyId}`);
    return {
      success: true,
      data: {
        shareId: kept.id,
        shareToken: kept.share_token,
        shortCode: kept.short_code,
      },
    };
  }

  revalidatePath('/dashboard/shares');
  revalidatePath(`/dashboard/case-studies/${caseStudyId}`);
  return {
    success: true,
    data: {
      shareId: share.id,
      shareToken: share.share_token,
      shortCode: share.short_code,
    },
  };
}

/**
 * Update an existing share.
 */
export async function updateShare(
  shareId: string,
  _prevState: ActionResult<void> | null,
  formData: FormData
): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to update a share'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Get share and verify ownership
  const { data: share, error: shareError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select('id, case_study:case_studies(created_by_user_id)')
    .eq('id', shareId)
    .single();

  if (shareError || !share || share.case_study?.created_by_user_id !== internalUserId) {
    return {
      success: false,
      error: { _form: ['Share not found or you do not have access'] },
    };
  }

  // Parse form data
  const rawData: Record<string, unknown> = {};

  const requiresPassword = formData.get('requiresPassword');
  if (requiresPassword !== null) {
    rawData.requiresPassword = requiresPassword === 'true';
  }

  const password = formData.get('password');
  if (password) {
    rawData.password = String(password);
  }

  const expiresAtRaw = formData.get('expiresAt');
  if (expiresAtRaw !== null) {
    rawData.expiresAt = expiresAtRaw === 'never' || expiresAtRaw === '' ? null : String(expiresAtRaw);
  }

  const status = formData.get('status');
  if (status) {
    rawData.status = status;
  }

  // Validate
  const result = shareUpdateSchema.safeParse(rawData);
  if (!result.success) {
    const errors = result.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.password) fieldErrors.password = errors.fieldErrors.password;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Build update object
  const updateData: Record<string, unknown> = {};

  if (result.data.requiresPassword !== undefined) {
    updateData.requires_password = result.data.requiresPassword;
  }

  if (result.data.password) {
    updateData.password_hash = await bcrypt.hash(result.data.password, 10);
  }

  if (result.data.expiresAt !== undefined) {
    updateData.expires_at = result.data.expiresAt;
  }

  if (result.data.status !== undefined) {
    updateData.status = result.data.status;
  }

  // Update share
  const { error: updateError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .update(updateData)
    .eq('id', shareId);

  if (updateError) {
    console.error('Error updating share:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update share. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/shares');
  revalidatePath(`/dashboard/shares/${shareId}`);
  return { success: true };
}

/**
 * Revoke a share.
 */
export async function revokeShare(shareId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to revoke a share'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Get share and verify ownership
  const { data: share, error: shareError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select('id, case_study_id, case_study:case_studies(created_by_user_id)')
    .eq('id', shareId)
    .single();

  if (shareError || !share || share.case_study?.created_by_user_id !== internalUserId) {
    return {
      success: false,
      error: { _form: ['Share not found or you do not have access'] },
    };
  }

  // Revoke share
  const { error: updateError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .update({ status: 'revoked' })
    .eq('id', shareId);

  if (updateError) {
    console.error('Error revoking share:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to revoke share. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/shares');
  revalidatePath(`/dashboard/shares/${shareId}`);
  revalidatePath(`/dashboard/case-studies/${share.case_study_id}`);
  return { success: true };
}

/**
 * Regenerate share link with new token.
 */
export async function regenerateShareLink(
  shareId: string
): Promise<ActionResult<{ shareToken: string; shortCode: string }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to regenerate a share link'] },
    };
  }

  // Get internal user ID and active profile from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id, active_profile_id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Fetch profile name for short code prefix
  let namePrefix = '';
  if (internalUser.active_profile_id) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: profile } = await (supabase as any)
      .from('profiles')
      .select('first_name')
      .eq('id', internalUser.active_profile_id)
      .single();
    if (profile?.first_name) {
      namePrefix = slugifyName(profile.first_name);
    }
  }

  // Get share and verify ownership
  const { data: share, error: shareError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select('id, case_study:case_studies(created_by_user_id)')
    .eq('id', shareId)
    .single();

  if (shareError || !share || share.case_study?.created_by_user_id !== internalUserId) {
    return {
      success: false,
      error: { _form: ['Share not found or you do not have access'] },
    };
  }

  // Generate new tokens
  const newShareToken = generateShareToken(32);
  const newRandomCode = generateShortCode(6);
  const newShortCode = namePrefix ? `${namePrefix}-${newRandomCode}` : newRandomCode;

  // Update share
  const { error: updateError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .update({
      share_token: newShareToken,
      short_code: newShortCode,
    })
    .eq('id', shareId);

  if (updateError) {
    console.error('Error regenerating share link:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to regenerate share link. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/shares');
  revalidatePath(`/dashboard/shares/${shareId}`);
  return {
    success: true,
    data: {
      shareToken: newShareToken,
      shortCode: newShortCode,
    },
  };
}

/**
 * Delete a share permanently.
 */
export async function deleteShare(shareId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to delete a share'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Get share and verify ownership
  const { data: share, error: shareError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select('id, case_study_id, case_study:case_studies(created_by_user_id)')
    .eq('id', shareId)
    .single();

  if (shareError || !share || share.case_study?.created_by_user_id !== internalUserId) {
    return {
      success: false,
      error: { _form: ['Share not found or you do not have access'] },
    };
  }

  // Delete share
  const { error: deleteError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .delete()
    .eq('id', shareId);

  if (deleteError) {
    console.error('Error deleting share:', deleteError);
    return {
      success: false,
      error: { _form: ['Failed to delete share. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/shares');
  revalidatePath(`/dashboard/case-studies/${share.case_study_id}`);
  return { success: true };
}

/**
 * Proactively deactivate excess shares after the grace period expires.
 * Called from the dashboard layout for affected users. Idempotent.
 */
export async function deactivateExcessShares(): Promise<{ deactivated: number }> {
  await requireVerifiedUser();
  // Resolve internal user ID from auth session (never trust client-supplied IDs with admin client)
  const authClient = await createServerClient();
  const { data: { user: authUser } } = await authClient.auth.getUser();
  if (!authUser) return { deactivated: 0 };

  const supabase = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userRow } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();
  if (!userRow) return { deactivated: 0 };

  const internalUserId = userRow.id;

  // Get subscription limits and downgrade info
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (supabase as any)
    .from('subscriptions')
    .select('max_shares, downgraded_at')
    .eq('user_id', internalUserId)
    .single();

  if (!subscription?.downgraded_at) {
    return { deactivated: 0 };
  }

  // Check if grace period (30 days) has expired
  const gracePeriodEnd = new Date(subscription.downgraded_at);
  gracePeriodEnd.setDate(gracePeriodEnd.getDate() + 30);
  if (new Date() < gracePeriodEnd) {
    return { deactivated: 0 };
  }

  // Get all active shares for user's case studies, ordered by created_at desc (keep newest)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: caseStudies } = await (supabase as any)
    .from('case_studies')
    .select('id')
    .eq('created_by_user_id', internalUserId);

  const caseStudyIds = (caseStudies ?? []).map((cs: { id: string }) => cs.id);
  if (caseStudyIds.length === 0) {
    return { deactivated: 0 };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: activeShares } = await (supabase as any)
    .from('shares')
    .select('id')
    .in('case_study_id', caseStudyIds)
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (!activeShares || activeShares.length <= subscription.max_shares) {
    return { deactivated: 0 };
  }

  // Shares beyond the limit should be revoked (keep the newest max_shares)
  const sharesToRevoke = activeShares.slice(subscription.max_shares).map((s: { id: string }) => s.id);

  if (sharesToRevoke.length === 0) {
    return { deactivated: 0 };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('shares')
    .update({ status: 'revoked' })
    .in('id', sharesToRevoke);

  if (error) {
    console.error('Error deactivating excess shares:', error);
    return { deactivated: 0 };
  }

  return { deactivated: sharesToRevoke.length };
}

/**
 * Proactively revoke shares pointing to over-limit case studies.
 *
 * Runs from the dashboard layout on every page load (cheap — just a
 * count + couple of selects). Unlike `deactivateExcessShares` which
 * waits 30 days after `downgraded_at`, this fires immediately because
 * the gate already runs on every share view; revoking proactively
 * just keeps the DB tidy and prevents the doctor from getting an
 * "available… then suddenly 410" experience.
 *
 * Idempotent.
 */
export async function revokeOverlimitShares(): Promise<{ deactivated: number }> {
  await requireVerifiedUser();
  const authClient = await createServerClient();
  const { data: { user: authUser } } = await authClient.auth.getUser();
  if (!authUser) return { deactivated: 0 };

  const supabase = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userRow } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();
  if (!userRow) return { deactivated: 0 };

  const internalUserId = userRow.id;

  // All active shares grouped by case study, ordered newest-first so we
  // can compute case-study rank without re-querying.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: caseStudies } = await (supabase as any)
    .from('case_studies')
    .select('id, created_at')
    .eq('created_by_user_id', internalUserId)
    .order('created_at', { ascending: false });

  const csList = (caseStudies ?? []) as Array<{ id: string }>;
  if (csList.length === 0) return { deactivated: 0 };
  const csIds = csList.map((cs) => cs.id);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (supabase as any)
    .from('subscriptions')
    .select('max_case_study_records, max_case_studies')
    .eq('user_id', internalUserId)
    .single();
  if (!subscription) return { deactivated: 0 };

  const maxRecords = Number(subscription.max_case_study_records ?? 0);
  const maxCaseStudies = Number(subscription.max_case_studies ?? 0);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: activeShares } = await (supabase as any)
    .from('shares')
    .select('id, case_study_id')
    .in('case_study_id', csIds)
    .eq('status', 'active');

  if (!activeShares || activeShares.length === 0) return { deactivated: 0 };

  // Build set of "extra" case study IDs (rank > maxCaseStudies).
  const extraIds = new Set<string>(
    maxCaseStudies > 0 ? csList.slice(maxCaseStudies).map((cs) => cs.id) : [],
  );

  // For records-over-limit, query item counts only for case studies that
  // actually back an active share — limits the count() fan-out.
  const checkedCsIds: string[] = Array.from(
    new Set<string>(
      (activeShares as Array<{ case_study_id: string }>).map((s) => s.case_study_id),
    ),
  );
  const overRecordCsIds = new Set<string>();
  if (maxRecords > 0 && checkedCsIds.length > 0) {
    await Promise.all(
      checkedCsIds.map(async (csId: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { count } = await (supabase as any)
          .from('case_study_items')
          .select('*', { count: 'exact', head: true })
          .eq('case_study_id', csId);
        if ((count ?? 0) > maxRecords) overRecordCsIds.add(csId);
      }),
    );
  }

  const sharesToRevoke = (activeShares as Array<{ id: string; case_study_id: string }>)
    .filter((s) => extraIds.has(s.case_study_id) || overRecordCsIds.has(s.case_study_id))
    .map((s) => s.id);

  if (sharesToRevoke.length === 0) return { deactivated: 0 };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('shares')
    .update({ status: 'revoked', updated_at: new Date().toISOString() })
    .in('id', sharesToRevoke);

  if (error) {
    console.error('Error revoking over-limit shares:', error);
    return { deactivated: 0 };
  }

  return { deactivated: sharesToRevoke.length };
}

/**
 * Verify share password (public - no auth required).
 * Uses admin client to bypass RLS.
 */
export async function verifySharePassword(
  shareToken: string,
  password: string
): Promise<ActionResult<{ valid: boolean }>> {
  await requireVerifiedUser();
  // Rate limit: 5 attempts per token per 5 minutes
  const { allowed, retryAfterSec } = checkRateLimit(`share-pw:${shareToken}`, { max: 5, windowSec: 300 });
  if (!allowed) {
    return {
      success: false,
      error: { _form: [`Too many attempts. Try again in ${retryAfterSec} seconds.`] },
    };
  }

  const supabase = await createAdminClient();

  // Get share by token or short code
  const { data: shareByToken, error: shareError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select('id, password_hash, requires_password, status, expires_at')
    .eq('share_token', shareToken)
    .single();

  let share = shareByToken;
  if (shareError || !share) {
    // Try short code
    const { data: shareByCode, error: codeError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
      .from('shares')
      .select('id, password_hash, requires_password, status, expires_at')
      .eq('short_code', shareToken)
      .single();

    if (codeError || !shareByCode) {
      return {
        success: false,
        error: { _form: ['Share not found'] },
      };
    }
    share = shareByCode;
  }

  // Check if share is active
  if (share.status === 'revoked') {
    return {
      success: false,
      error: { _form: ['This share has been revoked'] },
    };
  }

  if (share.expires_at && new Date(share.expires_at) < new Date()) {
    return {
      success: false,
      error: { _form: ['This share has expired'] },
    };
  }

  // Check if password protection is enabled
  if (!share.requires_password || !share.password_hash) {
    return { success: true, data: { valid: true } };
  }

  // Verify password
  const isValid = await bcrypt.compare(password, share.password_hash);

  if (!isValid) {
    return {
      success: false,
      error: { _form: ['Invalid password'] },
    };
  }

  return { success: true, data: { valid: true } };
}

/**
 * Log share access (public - no auth required).
 * Uses admin client to bypass RLS.
 * Reads IP and User-Agent from request headers server-side for integrity.
 */
export async function logShareAccess(
  shareToken: string,
): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const { headers } = await import('next/headers');
  const headerStore = await headers();
  const ipAddress = headerStore.get('cf-connecting-ip') ?? headerStore.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const cfCountry = headerStore.get('cf-ipcountry');
  const userAgent = headerStore.get('user-agent') ?? null;

  const supabase = await createAdminClient();

  // Get share by token or short code
  const { data: shareByToken, error: shareError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select('id')
    .eq('share_token', shareToken)
    .single();

  let share = shareByToken;
  if (shareError || !share) {
    // Try short code
    const { data: shareByCode, error: codeError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
      .from('shares')
      .select('id')
      .eq('short_code', shareToken)
      .single();

    if (codeError || !shareByCode) {
      return {
        success: false,
        error: { _form: ['Share not found'] },
      };
    }
    share = shareByCode;
  }

  // Geocode IP for map visualization
  const geo = await geocodeIp({ ip: ipAddress, cfCountry });

  // Log access (security audit trail)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any).from('share_access_logs').insert({
    share_id: share.id,
    ip_address: ipAddress,
    user_agent: userAgent,
    ...(geo && {
      latitude: geo.latitude,
      longitude: geo.longitude,
      city: geo.city,
      country_code: geo.country_code,
    }),
  });

  return { success: true };
}
