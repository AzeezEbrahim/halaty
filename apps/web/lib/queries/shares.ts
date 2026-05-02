import { createServerClient, createAdminClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';
import { getSafeAuthUser } from './user';

export type Share = Tables<'shares'>;
export type ShareAccessLog = Tables<'share_access_logs'>;
export type CaseStudy = Tables<'case_studies'>;

export interface ShareFilters {
  status?: 'all' | 'active' | 'expired' | 'revoked';
  search?: string;
  caseStudyId?: string;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
}

export interface ShareWithCaseStudy extends Share {
  case_study: CaseStudy;
}

// Type alias for share access log entries (can be extended with computed fields if needed)
export type AccessLogEntry = ShareAccessLog;

/**
 * Get all shares for the active profile with optional filtering.
 * Shares are ordered by created_at (newest first).
 *
 * profileId is REQUIRED — RLS only enforces user-level ownership of
 * the underlying case study, which lets ALL the user's profiles
 * through. Profile-level isolation is app-level only.
 */
export async function getShares(
  profileId: string,
  filters?: ShareFilters
): Promise<ShareWithCaseStudy[]> {
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return [];
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user ID:', userError);
    return [];
  }

  const internalUserId = internalUser.id;

  // First get the active profile's case study IDs
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const csQuery = (supabase as any)
    .from('case_studies')
    .select('id')
    .eq('created_by_user_id', internalUserId)
    .eq('profile_id', profileId);

  const { data: caseStudies, error: csError } = await csQuery;

  if (csError || !caseStudies || caseStudies.length === 0) {
    return [];
  }

  const caseStudyIds = caseStudies.map((cs: { id: string }) => cs.id);

  let query = supabase
    .from('shares')
    .select(`
      id,
      case_study_id,
      share_token,
      short_code,
      status,
      requires_password,
      expires_at,
      shared_via,
      created_at,
      updated_at,
      case_study:case_studies(*)
    `)
    .in('case_study_id', caseStudyIds)
    .order('created_at', { ascending: false });

  // Apply filters
  if (filters?.status && filters.status !== 'all') {
    if (filters.status === 'expired') {
      // Expired means status is active but expires_at is in the past
      query = query
        .eq('status', 'active')
        .lt('expires_at', new Date().toISOString());
    } else if (filters.status === 'active') {
      // Active means status is active AND (no expiry OR expiry in future)
      query = query.eq('status', 'active').or(
        `expires_at.is.null,expires_at.gt.${new Date().toISOString()}`
      );
    } else {
      query = query.eq('status', filters.status);
    }
  }

  if (filters?.caseStudyId) {
    query = query.eq('case_study_id', filters.caseStudyId);
  }

  if (filters?.search) {
    // Search in case study title
    query = query.textSearch('case_study.title', filters.search, {
      type: 'websearch',
    });
  }

  if (filters?.dateFrom) {
    query = query.gte('created_at', filters.dateFrom);
  }

  if (filters?.dateTo) {
    query = query.lte('created_at', filters.dateTo);
  }

  if (filters?.limit) {
    query = query.limit(filters.limit);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching shares:', error);
    return [];
  }

  return (data ?? []) as ShareWithCaseStudy[];  // Type assertion needed for relation typing
}

/**
 * Get a single share by ID.
 * Returns null if not found or it doesn't belong to the active profile's case study.
 * profileId is REQUIRED — see getShares for rationale.
 */
export async function getShare(
  shareId: string,
  profileId: string
): Promise<ShareWithCaseStudy | null> {
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return null;
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user ID:', userError);
    return null;
  }

  const internalUserId = internalUser.id;

  const { data, error } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select(`
      id,
      case_study_id,
      share_token,
      short_code,
      status,
      requires_password,
      expires_at,
      shared_via,
      created_at,
      updated_at,
      case_study:case_studies(*)
    `)
    .eq('id', shareId)
    .single();

  if (error) {
    console.error('Error fetching share:', error);
    return null;
  }

  // Verify user owns the case study AND it belongs to the active profile
  if (
    data?.case_study?.created_by_user_id !== internalUserId ||
    data?.case_study?.profile_id !== profileId
  ) {
    return null;
  }

  return data as ShareWithCaseStudy | null;
}

/**
 * Get access logs for a share with pagination.
 * profileId is REQUIRED — see getShares for rationale.
 */
export async function getShareAccessLogs(
  shareId: string,
  profileId: string,
  page: number = 1,
  pageSize: number = 20
): Promise<{ logs: AccessLogEntry[]; total: number }> {
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return { logs: [], total: 0 };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user ID:', userError);
    return { logs: [], total: 0 };
  }

  const internalUserId = internalUser.id;

  // Verify share belongs to user's case study AND active profile
  const { data: share, error: shareError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select('case_study:case_studies(created_by_user_id, profile_id)')
    .eq('id', shareId)
    .single();

  if (
    shareError ||
    !share ||
    share.case_study?.created_by_user_id !== internalUserId ||
    share.case_study?.profile_id !== profileId
  ) {
    return { logs: [], total: 0 };
  }

  // Get total count
  const { count, error: countError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('share_access_logs')
    .select('*', { count: 'exact', head: true })
    .eq('share_id', shareId);

  if (countError) {
    console.error('Error counting access logs:', countError);
    return { logs: [], total: 0 };
  }

  // Get paginated logs
  const offset = (page - 1) * pageSize;

  const { data: logs, error: logsError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('share_access_logs')
    .select('*')
    .eq('share_id', shareId)
    .order('accessed_at', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (logsError) {
    console.error('Error fetching access logs:', logsError);
    return { logs: [], total: count ?? 0 };
  }

  return {
    logs: (logs ?? []) as AccessLogEntry[],
    total: count ?? 0,
  };
}

/**
 * Aggregated access point for map display.
 */
export interface AccessMapPoint {
  latitude: number;
  longitude: number;
  city: string;
  country_code: string;
  count: number;
  last_accessed_at: string;
}

/**
 * Get aggregated access map data for a share.
 * Returns points with non-null lat/lng grouped by city+country.
 * profileId is REQUIRED — see getShares for rationale.
 */
export async function getShareAccessMapData(
  shareId: string,
  profileId: string
): Promise<AccessMapPoint[]> {
  const supabase = await createServerClient();

  const authUser = await getSafeAuthUser();
  if (!authUser) return [];

  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) return [];

  // Verify share belongs to user's case study AND active profile
  const { data: share, error: shareError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select('case_study:case_studies(created_by_user_id, profile_id)')
    .eq('id', shareId)
    .single();

  if (
    shareError ||
    !share ||
    share.case_study?.created_by_user_id !== internalUser.id ||
    share.case_study?.profile_id !== profileId
  ) {
    return [];
  }

  // Get all logs with geo data
  const { data: logs, error: logsError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('share_access_logs')
    .select('latitude, longitude, city, country_code, accessed_at')
    .eq('share_id', shareId)
    .not('latitude', 'is', null)
    .not('longitude', 'is', null)
    .order('accessed_at', { ascending: false });

  if (logsError || !logs) return [];

  // Aggregate by city+country_code client-side
  const grouped = new Map<string, AccessMapPoint>();
  for (const log of logs) {
    const key = `${log.city ?? ''}|${log.country_code ?? ''}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.count++;
    } else {
      grouped.set(key, {
        latitude: log.latitude,
        longitude: log.longitude,
        city: log.city ?? '',
        country_code: log.country_code ?? '',
        count: 1,
        last_accessed_at: log.accessed_at,
      });
    }
  }

  return Array.from(grouped.values());
}

/**
 * Get a share by token for public access.
 * This uses the admin client to bypass RLS since public viewers aren't authenticated.
 */
export async function getShareByToken(token: string): Promise<{
  share: Share;
  caseStudy: CaseStudy;
  isExpired: boolean;
  isRevoked: boolean;
} | null> {
  const supabase = await createAdminClient();

  const { data, error } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select(`
      id,
      case_study_id,
      share_token,
      short_code,
      status,
      requires_password,
      expires_at,
      shared_via,
      created_at,
      updated_at,
      case_study:case_studies(*)
    `)
    .eq('share_token', token)
    .single();

  if (error || !data) {
    // Try short code if token lookup fails
    const { data: dataByCode, error: codeError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
      .from('shares')
      .select(`
        *,
        case_study:case_studies(*)
      `)
      .eq('short_code', token)
      .single();

    if (codeError || !dataByCode) {
      console.error('Error fetching share by token:', error || codeError);
      return null;
    }

    const now = new Date();
    const isExpired =
      dataByCode.status === 'active' &&
      dataByCode.expires_at &&
      new Date(dataByCode.expires_at) < now;

    return {
      share: dataByCode,
      caseStudy: dataByCode.case_study,
      isExpired,
      isRevoked: dataByCode.status === 'revoked',
    };
  }

  const now = new Date();
  const isExpired =
    data.status === 'active' &&
    data.expires_at &&
    new Date(data.expires_at) < now;

  return {
    share: data,
    caseStudy: data.case_study,
    isExpired,
    isRevoked: data.status === 'revoked',
  };
}

/**
 * Check if user has reached their share limit.
 *
 * @param authUserId - The Supabase auth user ID (from authUser.id)
 */
export async function checkShareLimit(authUserId: string): Promise<{
  allowed: boolean;
  current: number;
  max: number;
}> {
  const supabase = await createServerClient();

  // First, get the internal user ID from auth user ID
  const { data: user, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUserId)
    .single();

  if (userError || !user) {
    console.error('Error fetching internal user ID:', userError);
    return { allowed: false, current: 0, max: 1 };
  }

  const internalUserId = user.id;

  // Get subscription limits using internal user ID
  const { data: subscription, error: subError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('subscriptions')
    .select('max_shares')
    .eq('user_id', internalUserId)
    .single();

  if (subError || !subscription) {
    console.error('Error fetching subscription:', subError);
    // Default to free tier limit
    return { allowed: false, current: 0, max: 1 };
  }

  // Get user's case study IDs using internal user ID
  const { data: caseStudies, error: csError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .select('id')
    .eq('created_by_user_id', internalUserId);

  if (csError || !caseStudies || caseStudies.length === 0) {
    return { allowed: true, current: 0, max: subscription.max_shares };
  }

  const caseStudyIds = caseStudies.map((cs: { id: string }) => cs.id);

  // Count existing active shares
  const { count, error: countError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select('*', { count: 'exact', head: true })
    .in('case_study_id', caseStudyIds)
    .eq('status', 'active');

  if (countError) {
    console.error('Error counting shares:', countError);
    return { allowed: false, current: 0, max: subscription.max_shares };
  }

  const current = count ?? 0;
  const max = subscription.max_shares;

  return {
    allowed: current < max,
    current,
    max,
  };
}

/**
 * Get share statistics for a user.
 */
export interface ShareStats {
  total: number;
  active: number;
  expired: number;
  revoked: number;
}

export async function getShareStats(profileId: string): Promise<ShareStats> {
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return { total: 0, active: 0, expired: 0, revoked: 0 };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user ID:', userError);
    return { total: 0, active: 0, expired: 0, revoked: 0 };
  }

  const internalUserId = internalUser.id;

  // Get the active profile's case study IDs
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const csQuery = (supabase as any)
    .from('case_studies')
    .select('id')
    .eq('created_by_user_id', internalUserId)
    .eq('profile_id', profileId);

  const { data: caseStudies, error: csError } = await csQuery;

  if (csError || !caseStudies || caseStudies.length === 0) {
    return { total: 0, active: 0, expired: 0, revoked: 0 };
  }

  const caseStudyIds = caseStudies.map((cs: { id: string }) => cs.id);

  // Get all shares
  const { data: shares, error } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select('id, status, expires_at')
    .in('case_study_id', caseStudyIds);

  if (error || !shares) {
    console.error('Error fetching share stats:', error);
    return { total: 0, active: 0, expired: 0, revoked: 0 };
  }

  const now = new Date();
  let active = 0;
  let expired = 0;
  let revoked = 0;

  for (const share of shares) {
    if (share.status === 'revoked') {
      revoked++;
    } else if (
      share.status === 'active' &&
      share.expires_at &&
      new Date(share.expires_at) < now
    ) {
      expired++;
    } else if (share.status === 'active') {
      active++;
    }
  }

  return {
    total: shares.length,
    active,
    expired,
    revoked,
  };
}
