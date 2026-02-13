/**
 * Document Queries
 *
 * Server-side queries for fetching document data.
 * These queries run on the server and use the authenticated Supabase client.
 */

import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';
import { DOCUMENT_IMAGE_FORMATS } from '@/lib/constants/documents';

/** Escape special characters for Postgres LIKE/ILIKE patterns. */
function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export type Document = Tables<'documents'>;
export type LabResult = Tables<'lab_results'>;

export interface LabResultWithStatus extends LabResult {
  status: 'normal' | 'high' | 'low' | 'unknown';
}

// All supported image formats
const IMAGE_FORMATS = DOCUMENT_IMAGE_FORMATS;

export interface DocumentFilters {
  fileFormat?: string; // pdf, jpg, png, webp, heic, heif, tiff, gif, bmp, or 'images' for all images
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  tags?: string[];
  hospitalName?: string;
  doctorName?: string;
  limit?: number;
}

/**
 * Get all documents for a profile with optional filtering.
 * Documents are ordered by document_date (newest first), then created_at.
 */
export async function getDocuments(
  profileId: string,
  filters?: DocumentFilters
): Promise<Document[]> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from('documents')
    .select('*')
    .eq('profile_id', profileId)
    .order('document_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  // Apply filters
  if (filters?.fileFormat) {
    if (filters.fileFormat === 'images') {
      // Filter for any image format
      query = query.in('file_format', IMAGE_FORMATS);
    } else {
      query = query.eq('file_format', filters.fileFormat);
    }
  }

  if (filters?.dateFrom) {
    query = query.gte('document_date', filters.dateFrom);
  }

  if (filters?.dateTo) {
    query = query.lte('document_date', filters.dateTo);
  }

  if (filters?.search) {
    const s = escapeLike(filters.search);
    query = query.or(
      `title.ilike.%${s}%,hospital_name.ilike.%${s}%,doctor_name.ilike.%${s}%`
    );
  }

  if (filters?.tags && filters.tags.length > 0) {
    query = query.contains('tags', filters.tags);
  }

  if (filters?.hospitalName) {
    query = query.ilike('hospital_name', `%${escapeLike(filters.hospitalName)}%`);
  }

  if (filters?.doctorName) {
    query = query.ilike('doctor_name', `%${escapeLike(filters.doctorName)}%`);
  }

  if (filters?.limit) {
    query = query.limit(filters.limit);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching documents:', error);
    return [];
  }

  return (data ?? []) as Document[];
}

/**
 * Get a single document by ID.
 * Returns null if not found or user doesn't have access.
 */
export async function getDocument(documentId: string): Promise<Document | null> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('documents')
    .select('*')
    .eq('id', documentId)
    .single();

  if (error) {
    console.error('Error fetching document:', error);
    return null;
  }

  return data as Document | null;
}

/**
 * Get document statistics for a profile.
 */
export interface DocumentStats {
  total: number;
  byFormat: {
    pdf: number;
    jpg: number;
    png: number;
  };
  recentCount: number; // last 30 days
}

export async function getDocumentStats(profileId: string): Promise<DocumentStats> {
  const supabase = await createServerClient();

  // Get all documents for the profile
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: documents, error } = await (supabase as any)
    .from('documents')
    .select('file_format, created_at')
    .eq('profile_id', profileId);

  if (error || !documents) {
    console.error('Error fetching document stats:', error);
    return {
      total: 0,
      byFormat: { pdf: 0, jpg: 0, png: 0 },
      recentCount: 0,
    };
  }

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const stats: DocumentStats = {
    total: documents.length,
    byFormat: { pdf: 0, jpg: 0, png: 0 },
    recentCount: 0,
  };

  for (const doc of documents) {
    // Count by format
    const format = doc.file_format as 'pdf' | 'jpg' | 'png';
    if (format in stats.byFormat) {
      stats.byFormat[format]++;
    }

    // Count recent
    if (new Date(doc.created_at) > thirtyDaysAgo) {
      stats.recentCount++;
    }
  }

  return stats;
}

/**
 * Get a signed URL for viewing/downloading a document.
 * The URL is valid for 1 hour.
 */
export async function getDocumentSignedUrl(
  filePath: string,
  expiresIn: number = 3600
): Promise<string | null> {
  const supabase = await createServerClient();

  const { data, error } = await supabase.storage
    .from('documents')
    .createSignedUrl(filePath, expiresIn);

  if (error) {
    console.error('Error creating signed URL:', error);
    return null;
  }

  return data.signedUrl;
}

/**
 * Get lab results for a specific document.
 * Returns biomarkers extracted by AI with their status.
 */
export async function getLabResultsForDocument(
  documentId: string
): Promise<LabResultWithStatus[]> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('lab_results')
    .select('*')
    .eq('document_id', documentId)
    .order('test_name', { ascending: true });

  if (error) {
    console.error('Error fetching lab results:', error);
    return [];
  }

  // Map lab results with computed status
  return (data ?? []).map((result: LabResult) => {
    let status: 'normal' | 'high' | 'low' | 'unknown' = 'unknown';

    if (result.reference_min !== null && result.reference_max !== null) {
      const value = Number(result.value);
      if (value < result.reference_min) {
        status = 'low';
      } else if (value > result.reference_max) {
        status = 'high';
      } else {
        status = 'normal';
      }
    } else if (result.is_abnormal) {
      // Fallback to is_abnormal flag if no reference range
      status = 'high'; // Default abnormal to high
    }

    return {
      ...result,
      status,
    };
  });
}

/**
 * Get all lab results for a profile.
 * Useful for charts and trend analysis across all documents.
 */
export async function getLabResultsForProfile(
  profileId: string,
  testName?: string
): Promise<LabResultWithStatus[]> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from('lab_results')
    .select('*')
    .eq('profile_id', profileId)
    .order('test_date', { ascending: true });

  if (testName) {
    query = query.eq('test_name', testName);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching lab results for profile:', error);
    return [];
  }

  return (data ?? []).map((result: LabResult) => {
    let status: 'normal' | 'high' | 'low' | 'unknown' = 'unknown';

    if (result.reference_min !== null && result.reference_max !== null) {
      const value = Number(result.value);
      if (value < result.reference_min) {
        status = 'low';
      } else if (value > result.reference_max) {
        status = 'high';
      } else {
        status = 'normal';
      }
    } else if (result.is_abnormal) {
      status = 'high';
    }

    return {
      ...result,
      status,
    };
  });
}
