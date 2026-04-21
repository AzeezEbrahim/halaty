import { createServerClient } from '@workspace/supabase/server';
import { getSafeAuthUser } from './user';

/**
 * Escape special characters for LIKE/ILIKE patterns.
 * Prevents SQL injection via wildcards (%, _) and backslash.
 */
function escapeLikePattern(str: string): string {
  return str.replace(/[%_\\]/g, '\\$&');
}

export interface SearchFilters {
  types?: ('documents' | 'imaging' | 'medications' | 'case_studies' | 'voice_notes')[];
  profileId?: string;
  limit?: number;
}

export interface SearchResultItem {
  id: string;
  type: 'document' | 'imaging' | 'medication' | 'case_study' | 'voice_note';
  title: string;
  subtitle?: string;
  date?: string;
  profileId?: string;
}

export interface SearchResults {
  documents: SearchResultItem[];
  imaging: SearchResultItem[];
  medications: SearchResultItem[];
  caseStudies: SearchResultItem[];
  voiceNotes: SearchResultItem[];
  total: number;
}

/**
 * Fetch recent records (no search filter) for the mention popup.
 * Returns the latest documents, medications, and voice notes.
 */
export async function getRecentRecords(
  profileId: string,
  limit = 5
): Promise<SearchResults> {
  const supabase = await createServerClient();

  const authUser = await getSafeAuthUser();
  if (!authUser) {
    return { documents: [], imaging: [], medications: [], caseStudies: [], voiceNotes: [], total: 0 };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAny = supabase as any;

  const results: SearchResults = {
    documents: [], imaging: [], medications: [], caseStudies: [], voiceNotes: [], total: 0,
  };

  const [docsRes, medsRes, vnRes] = await Promise.all([
    supabaseAny
      .from('documents')
      .select('id, title, document_date, hospital_name, doctor_name, profile_id')
      .eq('profile_id', profileId)
      .order('document_date', { ascending: false, nullsFirst: false })
      .limit(limit),
    supabaseAny
      .from('medications')
      .select('id, name, dosage_amount, dosage_unit, frequency_count, frequency_unit, prescribed_by, start_date, profile_id')
      .eq('profile_id', profileId)
      .order('start_date', { ascending: false, nullsFirst: false })
      .limit(limit),
    supabaseAny
      .from('voice_notes')
      .select('id, title, duration_seconds, created_at, profile_id')
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false })
      .limit(limit),
  ]);

  if (docsRes.data) {
    results.documents = (docsRes.data as Array<{
      id: string; title: string; document_date: string | null;
      hospital_name: string | null; doctor_name: string | null; profile_id: string | null;
    }>).map((doc) => ({
      id: doc.id,
      type: 'document' as const,
      title: doc.title,
      subtitle: [doc.hospital_name, doc.doctor_name].filter(Boolean).join(' - ') || undefined,
      date: doc.document_date || undefined,
      profileId: doc.profile_id || undefined,
    }));
    results.total += results.documents.length;
  }

  if (medsRes.data) {
    results.medications = (medsRes.data as Array<{
      id: string; name: string; dosage_amount: number | null; dosage_unit: string | null;
      frequency_count: number | null; frequency_unit: string | null;
      prescribed_by: string | null; start_date: string | null; profile_id: string | null;
    }>).map((med) => {
      const dosageStr = med.dosage_amount ? `${med.dosage_amount} ${med.dosage_unit ?? ''}`.trim() : null;
      return {
        id: med.id,
        type: 'medication' as const,
        title: med.name,
        subtitle: dosageStr || undefined,
        date: med.start_date || undefined,
        profileId: med.profile_id || undefined,
      };
    });
    results.total += results.medications.length;
  }

  if (vnRes.data) {
    results.voiceNotes = (vnRes.data as Array<{
      id: string; title: string; duration_seconds: number | null;
      created_at: string; profile_id: string | null;
    }>).map((vn) => {
      let durationStr: string | undefined;
      if (vn.duration_seconds) {
        const mins = Math.floor(vn.duration_seconds / 60);
        const secs = Math.round(vn.duration_seconds % 60);
        durationStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
      }
      return {
        id: vn.id,
        type: 'voice_note' as const,
        title: vn.title,
        subtitle: durationStr,
        date: vn.created_at,
        profileId: vn.profile_id || undefined,
      };
    });
    results.total += results.voiceNotes.length;
  }

  return results;
}

/**
 * Global search across all entity types.
 * Uses PostgreSQL ilike for text search.
 */
export async function globalSearch(
  query: string,
  filters?: SearchFilters
): Promise<SearchResults> {
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      documents: [],
      imaging: [],
      medications: [],
      caseStudies: [],
      voiceNotes: [],
      total: 0,
    };
  }

  // Get internal user ID from auth user ID
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: internalUser, error: userError } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user ID:', userError);
    return {
      documents: [],
      imaging: [],
      medications: [],
      caseStudies: [],
      voiceNotes: [],
      total: 0,
    };
  }

  // Note: internalUser.id is available via `internalUser` for RLS queries

  const searchQuery = escapeLikePattern(query.trim());
  if (!searchQuery) {
    return {
      documents: [],
      imaging: [],
      medications: [],
      caseStudies: [],
      voiceNotes: [],
      total: 0,
    };
  }

  const perTypeLimit = filters?.limit ?? 10;
  const types = filters?.types ?? ['documents', 'imaging', 'medications', 'case_studies', 'voice_notes'];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAny = supabase as any;

  // Prepare results
  const results: SearchResults = {
    documents: [],
    imaging: [],
    medications: [],
    caseStudies: [],
    voiceNotes: [],
    total: 0,
  };

  // Get user's profile IDs for filtering records that use profile_id (not created_by_user_id)
  const { data: userProfiles } = await supabaseAny
    .from('profiles')
    .select('id')
    .eq('user_id', internalUser.id);
  const profileIds = (userProfiles ?? []).map((p: { id: string }) => p.id);

  if (profileIds.length === 0) {
    return results;
  }

  // Build queries for requested types - run them in parallel
  type QueryPromise = Promise<{ data: unknown[] | null; error: unknown }>;
  const queries: { type: string; promise: QueryPromise }[] = [];

  if (types.includes('documents')) {
    let docQuery = supabaseAny
      .from('documents')
      .select('id, title, document_date, hospital_name, doctor_name, profile_id')
      .in('profile_id', profileIds)
      .or(
        `title.ilike.%${searchQuery}%,hospital_name.ilike.%${searchQuery}%,doctor_name.ilike.%${searchQuery}%,ai_summary.ilike.%${searchQuery}%`
      )
      .order('document_date', { ascending: false, nullsFirst: false })
      .limit(perTypeLimit);
    if (filters?.profileId) {
      docQuery = docQuery.eq('profile_id', filters.profileId);
    }
    queries.push({ type: 'documents', promise: docQuery });
  }

  if (types.includes('imaging')) {
    let imagingQuery = supabaseAny
      .from('imaging_studies')
      .select('id, title, modality, body_part, study_date, profile_id')
      .in('profile_id', profileIds)
      .or(
        `title.ilike.%${searchQuery}%,body_part.ilike.%${searchQuery}%,ai_summary.ilike.%${searchQuery}%`
      )
      .order('study_date', { ascending: false, nullsFirst: false })
      .limit(perTypeLimit);
    if (filters?.profileId) {
      imagingQuery = imagingQuery.eq('profile_id', filters.profileId);
    }
    queries.push({ type: 'imaging', promise: imagingQuery });
  }

  if (types.includes('medications')) {
    let medsQuery = supabaseAny
      .from('medications')
      .select('id, name, dosage_amount, dosage_unit, frequency_count, frequency_unit, prescribed_by, start_date, profile_id')
      .in('profile_id', profileIds)
      .or(
        `name.ilike.%${searchQuery}%,prescribed_by.ilike.%${searchQuery}%`
      )
      .order('start_date', { ascending: false, nullsFirst: false })
      .limit(perTypeLimit);
    if (filters?.profileId) {
      medsQuery = medsQuery.eq('profile_id', filters.profileId);
    }
    queries.push({ type: 'medications', promise: medsQuery });
  }

  if (types.includes('case_studies')) {
    let csQuery = supabaseAny
      .from('case_studies')
      .select('id, title, description, created_at, profile_id')
      .eq('created_by_user_id', internalUser.id)
      .or(
        `title.ilike.%${searchQuery}%,description.ilike.%${searchQuery}%`
      )
      .order('created_at', { ascending: false })
      .limit(perTypeLimit);
    if (filters?.profileId) {
      csQuery = csQuery.eq('profile_id', filters.profileId);
    }
    queries.push({ type: 'case_studies', promise: csQuery });
  }

  if (types.includes('voice_notes')) {
    let vnQuery = supabaseAny
      .from('voice_notes')
      .select('id, title, duration_seconds, created_at, profile_id')
      .in('profile_id', profileIds)
      .ilike('title', `%${searchQuery}%`)
      .order('created_at', { ascending: false })
      .limit(perTypeLimit);
    if (filters?.profileId) {
      vnQuery = vnQuery.eq('profile_id', filters.profileId);
    }
    queries.push({ type: 'voice_notes', promise: vnQuery });
  }

  // Execute all queries in parallel
  const queryResults = await Promise.all(queries.map(q => q.promise));

  // Process results by type
  queries.forEach((query, index) => {
    const result = queryResults[index];
    if (!result) return;
    const { data, error } = result;
    if (error) {
      console.error(`Search query error for type "${query.type}":`, error);
      return;
    }
    if (!data) return;

    switch (query.type) {
      case 'documents':
        results.documents = (data as Array<{
          id: string;
          title: string;
          document_date: string | null;
          hospital_name: string | null;
          doctor_name: string | null;
          profile_id: string | null;
        }>).map((doc) => ({
          id: doc.id,
          type: 'document' as const,
          title: doc.title,
          subtitle: [doc.hospital_name, doc.doctor_name].filter(Boolean).join(' - ') || undefined,
          date: doc.document_date || undefined,
          profileId: doc.profile_id || undefined,
        }));
        results.total += results.documents.length;
        break;

      case 'imaging':
        results.imaging = (data as Array<{
          id: string;
          title: string;
          modality: string | null;
          body_part: string | null;
          study_date: string | null;
          profile_id: string | null;
        }>).map((img) => ({
          id: img.id,
          type: 'imaging' as const,
          title: img.title,
          subtitle: [img.modality, img.body_part].filter(Boolean).join(' - ') || undefined,
          date: img.study_date || undefined,
          profileId: img.profile_id || undefined,
        }));
        results.total += results.imaging.length;
        break;

      case 'medications':
        results.medications = (data as Array<{
          id: string;
          name: string;
          dosage_amount: number | null;
          dosage_unit: string | null;
          frequency_count: number | null;
          frequency_unit: string | null;
          prescribed_by: string | null;
          start_date: string | null;
          profile_id: string | null;
        }>).map((med) => {
          const dosageStr = med.dosage_amount ? `${med.dosage_amount} ${med.dosage_unit ?? ''}`.trim() : null;
          let freqStr: string | null = null;
          if (med.frequency_unit === 'as_needed') freqStr = 'As needed';
          else if (med.frequency_unit && med.frequency_count) {
            if (med.frequency_count === 1) {
              freqStr = { hour: 'Hourly', day: 'Daily', week: 'Weekly', month: 'Monthly', year: 'Yearly' }[med.frequency_unit] ?? med.frequency_unit;
            } else {
              freqStr = `Every ${med.frequency_count} ${med.frequency_unit}s`;
            }
          }
          return {
            id: med.id,
            type: 'medication' as const,
            title: med.name,
            subtitle: [dosageStr, freqStr].filter(Boolean).join(' - ') || undefined,
            date: med.start_date || undefined,
            profileId: med.profile_id || undefined,
          };
        });
        results.total += results.medications.length;
        break;

      case 'case_studies':
        results.caseStudies = (data as Array<{
          id: string;
          title: string;
          description: string | null;
          created_at: string;
          profile_id: string | null;
        }>).map((cs) => ({
          id: cs.id,
          type: 'case_study' as const,
          title: cs.title,
          subtitle: cs.description?.slice(0, 50) || undefined,
          date: cs.created_at,
          profileId: cs.profile_id || undefined,
        }));
        results.total += results.caseStudies.length;
        break;

      case 'voice_notes':
        results.voiceNotes = (data as Array<{
          id: string;
          title: string;
          duration_seconds: number | null;
          created_at: string;
          profile_id: string | null;
        }>).map((vn) => {
          let durationStr: string | undefined;
          if (vn.duration_seconds) {
            const mins = Math.floor(vn.duration_seconds / 60);
            const secs = Math.round(vn.duration_seconds % 60);
            durationStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
          }
          return {
            id: vn.id,
            type: 'voice_note' as const,
            title: vn.title,
            subtitle: durationStr,
            date: vn.created_at,
            profileId: vn.profile_id || undefined,
          };
        });
        results.total += results.voiceNotes.length;
        break;
    }
  });

  return results;
}
