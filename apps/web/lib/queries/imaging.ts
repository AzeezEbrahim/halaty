/**
 * Imaging Queries
 *
 * Server-side queries for fetching imaging study data.
 * These queries run on the server and use the authenticated Supabase client.
 */

import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';

/** Escape special characters for Postgres LIKE/ILIKE patterns. */
function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export type ImagingStudy = Tables<'imaging_studies'>;
export type ImagingSeries = Tables<'imaging_series'>;
export type ImagingInstance = Tables<'imaging_instances'>;

export interface ImagingFilters {
  modality?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  limit?: number;
}

/**
 * Get all imaging studies for a profile with optional filtering.
 * Studies are ordered by study_date (newest first), then created_at.
 */
export async function getImagingStudies(
  profileId: string,
  filters?: ImagingFilters
): Promise<ImagingStudy[]> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from('imaging_studies')
    .select('*')
    .eq('profile_id', profileId)
    .order('study_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  // Apply filters
  if (filters?.modality) {
    query = query.eq('modality', filters.modality);
  }

  if (filters?.dateFrom) {
    query = query.gte('study_date', filters.dateFrom);
  }

  if (filters?.dateTo) {
    query = query.lte('study_date', filters.dateTo);
  }

  if (filters?.search) {
    const s = escapeLike(filters.search);
    query = query.or(
      `title.ilike.%${s}%,body_part.ilike.%${s}%`
    );
  }

  if (filters?.limit) {
    query = query.limit(filters.limit);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching imaging studies:', error);
    return [];
  }

  return (data ?? []) as ImagingStudy[];
}

/**
 * Get a single imaging study by ID with its series and instances.
 * Returns null if not found or user doesn't have access.
 */
export interface ImagingStudyWithDetails extends ImagingStudy {
  series: (ImagingSeries & { instances: ImagingInstance[] })[];
}

export async function getImagingStudy(
  studyId: string,
  profileId: string
): Promise<ImagingStudyWithDetails | null> {
  const supabase = await createServerClient();

  // Get the study — scope to active profile so a family-plan owner can't
  // open another profile's study via direct URL. RLS enforces user-level
  // ownership but allows ALL the user's profiles through; profile-level
  // isolation is app-level only.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: study, error: studyError } = await (supabase as any)
    .from('imaging_studies')
    .select('*')
    .eq('id', studyId)
    .eq('profile_id', profileId)
    .single();

  if (studyError || !study) {
    console.error('Error fetching imaging study:', studyError);
    return null;
  }

  // Get series with instances
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: seriesData, error: seriesError } = await (supabase as any)
    .from('imaging_series')
    .select(`
      *,
      instances:imaging_instances(*)
    `)
    .eq('study_id', studyId)
    .order('series_number', { ascending: true });

  if (seriesError) {
    console.error('Error fetching imaging series:', seriesError);
    return {
      ...(study as ImagingStudy),
      series: [],
    };
  }

  return {
    ...(study as ImagingStudy),
    series: (seriesData ?? []) as (ImagingSeries & { instances: ImagingInstance[] })[],
  };
}

/**
 * Get imaging statistics for a profile.
 */
export interface ImagingStats {
  total: number;
  byModality: Record<string, number>;
  recentCount: number; // last 30 days
}

export async function getImagingStats(profileId: string): Promise<ImagingStats> {
  const supabase = await createServerClient();

  // Get all studies for the profile
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: studies, error } = await (supabase as any)
    .from('imaging_studies')
    .select('modality, created_at')
    .eq('profile_id', profileId);

  if (error || !studies) {
    console.error('Error fetching imaging stats:', error);
    return {
      total: 0,
      byModality: {},
      recentCount: 0,
    };
  }

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const stats: ImagingStats = {
    total: studies.length,
    byModality: {},
    recentCount: 0,
  };

  for (const study of studies) {
    // Count by modality
    const modality = study.modality as string;
    stats.byModality[modality] = (stats.byModality[modality] ?? 0) + 1;

    // Count recent
    if (new Date(study.created_at) > thirtyDaysAgo) {
      stats.recentCount++;
    }
  }

  return stats;
}

/**
 * Get a signed URL for viewing/downloading an imaging instance.
 * The URL is valid for 1 hour.
 */
export async function getImagingSignedUrl(
  filePath: string,
  expiresIn: number = 3600
): Promise<string | null> {
  const supabase = await createServerClient();

  const { data, error } = await supabase.storage
    .from('imaging')
    .createSignedUrl(filePath, expiresIn);

  if (error) {
    console.error('Error creating signed URL:', error);
    return null;
  }

  return data.signedUrl;
}

/**
 * Check if an imaging study with the given study_instance_uid already exists for a profile.
 * Returns the existing study if found, null otherwise.
 */
export interface DuplicateStudyInfo {
  id: string;
  title: string;
  study_date: string | null;
  modality: string;
  created_at: string;
}

export async function checkDuplicateStudy(
  profileId: string,
  studyInstanceUid: string
): Promise<DuplicateStudyInfo | null> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('imaging_studies')
    .select('id, title, study_date, modality, created_at')
    .eq('profile_id', profileId)
    .eq('study_instance_uid', studyInstanceUid)
    .single();

  if (error || !data) {
    return null;
  }

  return data as DuplicateStudyInfo;
}
