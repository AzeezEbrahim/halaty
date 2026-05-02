import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';
import { getSafeAuthUser } from './user';

export type CaseStudy = Tables<'case_studies'>;
export type CaseStudyItem = Tables<'case_study_items'>;
export type Document = Tables<'documents'>;
export type ImagingStudy = Tables<'imaging_studies'>;
export type Medication = Tables<'medications'>;
export type Share = Tables<'shares'>;

/**
 * Escape special characters for LIKE/ILIKE patterns.
 * Prevents SQL injection via wildcards (%, _) and backslash.
 */
function escapeLikePattern(str: string): string {
  return str.replace(/[%_\\]/g, '\\$&');
}

export interface CaseStudyFilters {
  search?: string;
  shareStatus?: 'all' | 'shared' | 'not_shared' | 'expired';
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
}

export interface CaseStudyWithShareInfo extends CaseStudy {
  shares_count: number;
  active_shares_count: number;
  latest_share_status: 'active' | 'expired' | 'revoked' | null;
}

export interface CaseStudyItemWithRecord extends CaseStudyItem {
  document: Document | null;
  imaging_study: ImagingStudy | null;
  medication: Medication | null;
}

export interface CaseStudyWithItems extends CaseStudy {
  items: CaseStudyItemWithRecord[];
}

export interface CaseStudyWithDetails extends CaseStudy {
  items: CaseStudyItemWithRecord[];
  shares: Share[];
}

/**
 * Get all case studies for the active profile with optional filtering.
 * Case studies are ordered by created_at (newest first).
 *
 * profileId is REQUIRED — RLS only enforces user-level ownership, so
 * without an explicit profile filter a family-plan owner would see
 * case studies from other profiles they own.
 */
export async function getCaseStudies(
  profileId: string,
  filters?: CaseStudyFilters
): Promise<CaseStudyWithShareInfo[]> {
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

  let query = supabase
    .from('case_studies')
    .select(`
      *,
      shares:shares(id, status, expires_at)
    `)
    .eq('created_by_user_id', internalUserId)
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false });

  // Apply filters
  if (filters?.search) {
    const searchEscaped = escapeLikePattern(filters.search);
    query = query.or(
      `title.ilike.%${searchEscaped}%,description.ilike.%${searchEscaped}%`
    );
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
    console.error('Error fetching case studies:', error);
    return [];
  }

  // Process the results to add share info
  const now = new Date();
  const caseStudies: CaseStudyWithShareInfo[] = (data ?? []).map(
    (cs: CaseStudy & { shares: Share[] }) => {
      const shares = cs.shares || [];
      const activeShares = shares.filter(
        (s: Share) =>
          s.status === 'active' &&
          (!s.expires_at || new Date(s.expires_at) > now)
      );

      // Determine latest share status
      let latestShareStatus: 'active' | 'expired' | 'revoked' | null = null;
      if (shares.length > 0) {
        const activeExists = activeShares.length > 0;
        const expiredExists = shares.some(
          (s: Share) =>
            s.status === 'active' &&
            s.expires_at &&
            new Date(s.expires_at) <= now
        );
        const revokedExists = shares.some((s: Share) => s.status === 'revoked');

        if (activeExists) {
          latestShareStatus = 'active';
        } else if (expiredExists) {
          latestShareStatus = 'expired';
        } else if (revokedExists) {
          latestShareStatus = 'revoked';
        }
      }

      const { shares: _, ...caseStudyData } = cs;

      return {
        ...caseStudyData,
        shares_count: shares.length,
        active_shares_count: activeShares.length,
        latest_share_status: latestShareStatus,
      };
    }
  );

  // Apply share status filter
  if (filters?.shareStatus && filters.shareStatus !== 'all') {
    switch (filters.shareStatus) {
      case 'shared':
        return caseStudies.filter((cs) => cs.active_shares_count > 0);
      case 'not_shared':
        return caseStudies.filter((cs) => cs.shares_count === 0);
      case 'expired':
        return caseStudies.filter(
          (cs) =>
            cs.shares_count > 0 &&
            cs.active_shares_count === 0 &&
            cs.latest_share_status === 'expired'
        );
    }
  }

  return caseStudies;
}

/**
 * Get a single case study by ID.
 * Returns null if not found or it doesn't belong to the active profile.
 * profileId is REQUIRED — see getCaseStudies for rationale.
 */
export async function getCaseStudy(
  caseStudyId: string,
  profileId: string
): Promise<CaseStudy | null> {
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
    .from('case_studies')
    .select('*')
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId)
    .eq('profile_id', profileId)
    .single();

  if (error) {
    console.error('Error fetching case study:', error);
    return null;
  }

  return data;
}

/**
 * Get a case study with all its items and resolved documents/imaging/medications.
 * profileId is REQUIRED — see getCaseStudies for rationale.
 */
export async function getCaseStudyWithItems(
  caseStudyId: string,
  profileId: string
): Promise<CaseStudyWithItems | null> {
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

  // Get case study
  const { data: caseStudy, error: csError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .select('*')
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId)
    .eq('profile_id', profileId)
    .single();

  if (csError || !caseStudy) {
    console.error('Error fetching case study:', csError);
    return null;
  }

  // Get items with related documents, imaging, and medications
  const { data: items, error: itemsError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_study_items')
    .select(`
      *,
      document:documents(*),
      imaging_study:imaging_studies(*),
      medication:medications(*)
    `)
    .eq('case_study_id', caseStudyId)
    .order('display_order', { ascending: true });

  if (itemsError) {
    console.error('Error fetching case study items:', itemsError);
    return {
      ...caseStudy,
      items: [],
    };
  }

  return {
    ...caseStudy,
    items: items ?? [],
  };
}

/**
 * Get a case study with all details including items and shares.
 * profileId is REQUIRED — see getCaseStudies for rationale.
 */
export async function getCaseStudyWithDetails(
  caseStudyId: string,
  profileId: string
): Promise<CaseStudyWithDetails | null> {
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

  // Get case study
  const { data: caseStudy, error: csError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .select('*')
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId)
    .eq('profile_id', profileId)
    .single();

  if (csError || !caseStudy) {
    console.error('Error fetching case study:', csError);
    return null;
  }

  // Get items with related documents, imaging, and medications
  const { data: items, error: itemsError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_study_items')
    .select(`
      *,
      document:documents(*),
      imaging_study:imaging_studies(*),
      medication:medications(*)
    `)
    .eq('case_study_id', caseStudyId)
    .order('display_order', { ascending: true });

  // Get shares
  const { data: shares, error: sharesError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('shares')
    .select('*')
    .eq('case_study_id', caseStudyId)
    .order('created_at', { ascending: false });

  if (itemsError) {
    console.error('Error fetching case study items:', itemsError);
  }

  if (sharesError) {
    console.error('Error fetching shares:', sharesError);
  }

  return {
    ...caseStudy,
    items: items ?? [],
    shares: shares ?? [],
  };
}

/**
 * Check if user has reached their case study limit.
 *
 * @param authUserId - The Supabase auth user ID (from authUser.id)
 */
export async function checkCaseStudyLimit(authUserId: string): Promise<{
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
    .select('max_case_studies')
    .eq('user_id', internalUserId)
    .single();

  if (subError || !subscription) {
    console.error('Error fetching subscription:', subError);
    // Default to free tier limit
    return { allowed: false, current: 0, max: 1 };
  }

  // Count existing case studies using internal user ID
  const { count, error: countError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .select('*', { count: 'exact', head: true })
    .eq('created_by_user_id', internalUserId);

  if (countError) {
    console.error('Error counting case studies:', countError);
    return { allowed: false, current: 0, max: subscription.max_case_studies };
  }

  const current = count ?? 0;
  const max = subscription.max_case_studies;

  return {
    allowed: current < max,
    current,
    max,
  };
}

/**
 * Get case study statistics for a user.
 */
export interface CaseStudyStats {
  total: number;
  shared: number;
  itemsCount: number;
  recentCount: number; // last 30 days
}

export async function getCaseStudyStats(profileId: string): Promise<CaseStudyStats> {
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return { total: 0, shared: 0, itemsCount: 0, recentCount: 0 };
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
    return { total: 0, shared: 0, itemsCount: 0, recentCount: 0 };
  }

  const internalUserId = internalUser.id;

  // Get all case studies with shares
  const { data: caseStudies, error } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .select(`
      id,
      created_at,
      shares:shares(id, status, expires_at)
    `)
    .eq('created_by_user_id', internalUserId)
    .eq('profile_id', profileId);

  if (error || !caseStudies) {
    console.error('Error fetching case study stats:', error);
    return { total: 0, shared: 0, itemsCount: 0, recentCount: 0 };
  }

  // Get items count
  const caseStudyIds = caseStudies.map((cs: { id: string }) => cs.id);
  let itemsCount = 0;

  if (caseStudyIds.length > 0) {
    const { count, error: itemsError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
      .from('case_study_items')
      .select('*', { count: 'exact', head: true })
      .in('case_study_id', caseStudyIds);

    if (!itemsError) {
      itemsCount = count ?? 0;
    }
  }

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const now = new Date();

  let sharedCount = 0;
  let recentCount = 0;

  for (const cs of caseStudies) {
    // Count shared
    const hasActiveShare = (cs.shares || []).some(
      (s: Share) =>
        s.status === 'active' &&
        (!s.expires_at || new Date(s.expires_at) > now)
    );
    if (hasActiveShare) {
      sharedCount++;
    }

    // Count recent
    if (new Date(cs.created_at) > thirtyDaysAgo) {
      recentCount++;
    }
  }

  return {
    total: caseStudies.length,
    shared: sharedCount,
    itemsCount,
    recentCount,
  };
}
