/**
 * Medication Queries
 *
 * Server-side queries for fetching medication data.
 * These queries run on the server and use the authenticated Supabase client.
 */

import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';

/** Escape special characters for Postgres LIKE/ILIKE patterns. */
function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export type MedicationRow = Tables<'medications'>;
export type Medication = MedicationRow & {
  source_document?: { id: string; title: string | null } | null;
};

export interface MedicationFilters {
  isActive?: boolean;
  search?: string;
}

/**
 * Get all medications for a profile with optional filtering.
 * Medications are ordered by is_active (active first), then name.
 */
export async function getMedications(
  profileId: string,
  filters?: MedicationFilters
): Promise<Medication[]> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from('medications')
    .select('*, source_document:documents!medications_source_document_id_fkey(id, title)')
    .eq('profile_id', profileId)
    .order('is_active', { ascending: false })
    .order('name', { ascending: true });

  // Apply filters
  if (filters?.isActive !== undefined) {
    query = query.eq('is_active', filters.isActive);
  }

  if (filters?.search) {
    const s = escapeLike(filters.search);
    query = query.or(
      `name.ilike.%${s}%,prescribed_by.ilike.%${s}%`
    );
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching medications:', error);
    return [];
  }

  return (data ?? []) as Medication[];
}

/**
 * Get a single medication by ID.
 * Returns null if not found or user doesn't have access.
 */
export async function getMedication(medicationId: string): Promise<Medication | null> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('medications')
    .select('*')
    .eq('id', medicationId)
    .single();

  if (error) {
    console.error('Error fetching medication:', error);
    return null;
  }

  return data as Medication | null;
}

/**
 * Get medication statistics for a profile.
 */
export interface MedicationStats {
  total: number;
  active: number;
  inactive: number;
}

export async function getMedicationStats(profileId: string): Promise<MedicationStats> {
  const supabase = await createServerClient();

  // Get all medications for the profile
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: medications, error } = await (supabase as any)
    .from('medications')
    .select('is_active')
    .eq('profile_id', profileId);

  if (error || !medications) {
    console.error('Error fetching medication stats:', error);
    return {
      total: 0,
      active: 0,
      inactive: 0,
    };
  }

  const stats: MedicationStats = {
    total: medications.length,
    active: 0,
    inactive: 0,
  };

  for (const med of medications) {
    if (med.is_active) {
      stats.active++;
    } else {
      stats.inactive++;
    }
  }

  return stats;
}
