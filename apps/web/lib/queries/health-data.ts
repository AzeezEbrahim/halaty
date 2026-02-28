import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';
import { getSafeAuthUser } from './user';

/**
 * Escape special characters for LIKE/ILIKE patterns.
 * Prevents SQL injection via wildcards (%, _) and backslash.
 */
function escapeLikePattern(str: string): string {
  return str.replace(/[%_\\]/g, '\\$&');
}

export type LabResult = Tables<'lab_results'>;
export type VitalSign = Tables<'vital_signs'>;
export type Diagnosis = Tables<'diagnoses'>;

export interface LabResultsFilters {
  profileId?: string;
  testName?: string;
  isAbnormal?: boolean;
  startDate?: string;
  endDate?: string;
  limit?: number;
}

export interface VitalSignsFilters {
  profileId?: string;
  vitalType?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
}

export interface LabResultWithDocument extends LabResult {
  document?: {
    id: string;
    title: string;
    document_date: string | null;
    hospital_name: string | null;
  } | null;
}

export interface LabTrend {
  testName: string;
  unit: string;
  referenceMin: number | null;
  referenceMax: number | null;
  dataPoints: {
    date: string;
    value: number;
    isAbnormal: boolean;
    documentId: string;
  }[];
}

/**
 * Get lab results for the current user
 */
export async function getLabResults(
  filters?: LabResultsFilters
): Promise<LabResultWithDocument[]> {
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return [];
  }

  // Get internal user ID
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

  // Get profiles owned by this user
  const { data: profiles } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('user_id', internalUserId);

  if (!profiles || profiles.length === 0) {
    return [];
  }

  const profileIds = profiles.map((p: { id: string }) => p.id);

  // Build query
  let query = supabase
    .from('lab_results')
    .select(`
      *,
      document:documents(id, title, document_date, hospital_name)
    `)
    .in('profile_id', filters?.profileId ? [filters.profileId] : profileIds)
    .order('test_date', { ascending: false, nullsFirst: false });

  if (filters?.testName) {
    query = query.ilike('test_name', `%${escapeLikePattern(filters.testName)}%`);
  }

  if (filters?.isAbnormal !== undefined) {
    query = query.eq('is_abnormal', filters.isAbnormal);
  }

  if (filters?.startDate) {
    query = query.gte('test_date', filters.startDate);
  }

  if (filters?.endDate) {
    query = query.lte('test_date', filters.endDate);
  }

  if (filters?.limit) {
    query = query.limit(filters.limit);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching lab results:', error);
    return [];
  }

  return data || [];
}

/**
 * Get unique test names for filtering
 */
export async function getUniqueTestNames(profileId?: string): Promise<string[]> {
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return [];
  }

  // Get internal user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    return [];
  }

  const internalUserId = internalUser.id;

  // Get profiles
  const { data: profiles } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('user_id', internalUserId);

  if (!profiles || profiles.length === 0) {
    return [];
  }

  const profileIds = profiles.map((p: { id: string }) => p.id);

  // Get unique test names — prefer canonical_name for dedup
  const { data, error } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('lab_results')
    .select('test_name, canonical_name')
    .in('profile_id', profileId ? [profileId] : profileIds)
    .order('test_name');

  if (error || !data) {
    return [];
  }

  // Deduplicate by canonical_name (fallback to test_name)
  const uniqueNames = [...new Set(
    data.map((r: { test_name: string; canonical_name: string | null }) =>
      r.canonical_name || r.test_name
    )
  )].sort();
  return uniqueNames as string[];
}

/**
 * Get lab result trends for a specific test
 */
export async function getLabTrends(
  testName: string,
  profileId?: string
): Promise<LabTrend | null> {
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return null;
  }

  // Get internal user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    return null;
  }

  const internalUserId = internalUser.id;

  // Get profiles
  const { data: profiles } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('user_id', internalUserId);

  if (!profiles || profiles.length === 0) {
    return null;
  }

  const profileIds = profiles.map((p: { id: string }) => p.id);

  // Get all results for this test — match by canonical_name first, fallback to test_name
  const { data, error } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('lab_results')
    .select('value, unit, normalized_value, canonical_unit, reference_min, reference_max, is_abnormal, test_date, document_id')
    .or(`canonical_name.eq.${testName},test_name.eq.${testName}`)
    .in('profile_id', profileId ? [profileId] : profileIds)
    .not('test_date', 'is', null)
    .order('test_date', { ascending: true });

  if (error || !data || data.length === 0) {
    return null;
  }

  // Build trend data — use normalized values for consistent units
  const firstResult = data[0];
  return {
    testName,
    unit: (firstResult.canonical_unit || firstResult.unit) as string,
    referenceMin: firstResult.reference_min as number | null,
    referenceMax: firstResult.reference_max as number | null,
    dataPoints: data.map((r: {
      test_date: string;
      value: number;
      normalized_value: number | null;
      is_abnormal: boolean;
      document_id: string;
    }) => ({
      date: r.test_date,
      value: Number(r.normalized_value ?? r.value),
      isAbnormal: r.is_abnormal,
      documentId: r.document_id,
    })),
  };
}

/**
 * Get vital signs for the current user
 */
export async function getVitalSigns(
  filters?: VitalSignsFilters
): Promise<VitalSign[]> {
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return [];
  }

  // Get internal user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    return [];
  }

  const internalUserId = internalUser.id;

  // Get profiles
  const { data: profiles } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('user_id', internalUserId);

  if (!profiles || profiles.length === 0) {
    return [];
  }

  const profileIds = profiles.map((p: { id: string }) => p.id);

  // Build query
  let query = supabase
    .from('vital_signs')
    .select('*')
    .in('profile_id', filters?.profileId ? [filters.profileId] : profileIds)
    .order('measurement_date', { ascending: false, nullsFirst: false });

  if (filters?.vitalType) {
    query = query.eq('vital_type', filters.vitalType);
  }

  if (filters?.startDate) {
    query = query.gte('measurement_date', filters.startDate);
  }

  if (filters?.endDate) {
    query = query.lte('measurement_date', filters.endDate);
  }

  if (filters?.limit) {
    query = query.limit(filters.limit);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching vital signs:', error);
    return [];
  }

  return data || [];
}

export interface DiagnosisWithDocument extends Diagnosis {
  document?: {
    id: string;
    title: string;
    document_date: string | null;
    hospital_name: string | null;
  } | null;
}

/**
 * Get diagnoses for the current user
 */
export async function getDiagnoses(
  filters?: { profileId?: string; limit?: number }
): Promise<DiagnosisWithDocument[]> {
  const supabase = await createServerClient();
  const authUser = await getSafeAuthUser();
  if (!authUser) return [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: internalUser, error: userError } = await (supabase as any)
    .from('users').select('id').eq('external_auth_id', authUser.id).single();
  if (userError || !internalUser) return [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profiles } = await (supabase as any)
    .from('profiles').select('id').eq('user_id', internalUser.id);
  if (!profiles || profiles.length === 0) return [];

  const profileIds = profiles.map((p: { id: string }) => p.id);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from('diagnoses')
    .select(`
      *,
      document:documents(id, title, document_date, hospital_name)
    `)
    .in('profile_id', filters?.profileId ? [filters.profileId] : profileIds)
    .order('created_at', { ascending: false });

  if (filters?.limit) {
    query = query.limit(filters.limit);
  }

  const { data, error } = await query;
  if (error) {
    console.error('Error fetching diagnoses:', error);
    return [];
  }
  return data || [];
}

/**
 * Get AI-suggested medications (from extraction pipeline)
 */
export async function getAISuggestedMedications(
  filters?: { profileId?: string; limit?: number }
): Promise<Tables<'medications'>[]> {
  const supabase = await createServerClient();
  const authUser = await getSafeAuthUser();
  if (!authUser) return [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: internalUser, error: userError } = await (supabase as any)
    .from('users').select('id').eq('external_auth_id', authUser.id).single();
  if (userError || !internalUser) return [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profiles } = await (supabase as any)
    .from('profiles').select('id').eq('user_id', internalUser.id);
  if (!profiles || profiles.length === 0) return [];

  const profileIds = profiles.map((p: { id: string }) => p.id);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from('medications')
    .select('*')
    .in('profile_id', filters?.profileId ? [filters.profileId] : profileIds)
    .eq('ai_suggested', true)
    .order('created_at', { ascending: false });

  if (filters?.limit) {
    query = query.limit(filters.limit);
  }

  const { data, error } = await query;
  if (error) {
    console.error('Error fetching AI medications:', error);
    return [];
  }
  return data || [];
}

/**
 * Get AI extracted health data summary/stats
 */
export async function getHealthDataStats(profileId?: string): Promise<{
  totalLabResults: number;
  abnormalResults: number;
  recentTestNames: string[];
  totalVitalSigns: number;
  vitalTypes: string[];
  totalMedications: number;
  totalDiagnoses: number;
  needsReviewCount: number;
}> {
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  const emptyStats = {
    totalLabResults: 0,
    abnormalResults: 0,
    recentTestNames: [] as string[],
    totalVitalSigns: 0,
    vitalTypes: [] as string[],
    totalMedications: 0,
    totalDiagnoses: 0,
    needsReviewCount: 0,
  };

  if (!authUser) return emptyStats;

  // Get internal user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) return emptyStats;

  const internalUserId = internalUser.id;

  // Get profiles
  const { data: profiles } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('user_id', internalUserId);

  if (!profiles || profiles.length === 0) return emptyStats;

  const profileIds = profiles.map((p: { id: string }) => p.id);
  const filterIds = profileId ? [profileId] : profileIds;

  // Run all independent queries in parallel for better performance
  const [
    { count: totalLabResults },
    { count: abnormalResults },
    { data: recentTests },
    { count: totalVitalSigns },
    { data: vitals },
    { count: totalMedications },
    { count: totalDiagnoses },
    { count: needsReviewCount },
  ] = await Promise.all([
    // Lab results count
    supabase
      .from('lab_results')
      .select('*', { count: 'exact', head: true })
      .in('profile_id', filterIds),
    // Abnormal results count
    supabase
      .from('lab_results')
      .select('*', { count: 'exact', head: true })
      .in('profile_id', filterIds)
      .eq('is_abnormal', true),
    // Recent test names — select canonical_name for dedup
    supabase
      .from('lab_results')
      .select('test_name, canonical_name')
      .in('profile_id', filterIds)
      .order('test_date', { ascending: false, nullsFirst: false })
      .limit(10),
    // Vital signs count
    supabase
      .from('vital_signs')
      .select('*', { count: 'exact', head: true })
      .in('profile_id', filterIds),
    // Vital types
    supabase
      .from('vital_signs')
      .select('vital_type')
      .in('profile_id', filterIds),
    // AI-suggested medications count
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from('medications')
      .select('*', { count: 'exact', head: true })
      .in('profile_id', filterIds)
      .eq('ai_suggested', true),
    // Diagnoses count
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from('diagnoses')
      .select('*', { count: 'exact', head: true })
      .in('profile_id', filterIds),
    // Diagnoses needing review
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from('diagnoses')
      .select('*', { count: 'exact', head: true })
      .in('profile_id', filterIds)
      .eq('needs_review', true),
  ]);

  const recentTestNames = [...new Set((recentTests || []).map((t: { test_name: string; canonical_name: string | null }) => t.canonical_name || t.test_name))] as string[];
  const vitalTypes = [...new Set((vitals || []).map((v: { vital_type: string }) => v.vital_type))] as string[];

  return {
    totalLabResults: totalLabResults || 0,
    abnormalResults: abnormalResults || 0,
    recentTestNames,
    totalVitalSigns: totalVitalSigns || 0,
    vitalTypes,
    totalMedications: totalMedications || 0,
    totalDiagnoses: totalDiagnoses || 0,
    needsReviewCount: needsReviewCount || 0,
  };
}
