/**
 * Usage Queries
 *
 * Server-side queries for fetching storage and AI credit usage.
 */

import { createServerClient, createAdminClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';

export type StorageUsage = Tables<'storage_usage'>;
export type AiCredits = Tables<'ai_credits'>;

/**
 * Get storage usage for a user.
 */
export async function getStorageUsage(userId: string): Promise<StorageUsage | null> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('storage_usage')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error) {
    console.error('Error fetching storage usage:', error);
    return null;
  }

  return data as StorageUsage | null;
}

/**
 * Get AI credits for a user (current period).
 *
 * Auto-rolls the period: if no row matches the current month, INSERT a fresh
 * one with the user's current tier's ai_credits_monthly allocation. Without
 * this, after the first month expires there's no row to read or to deduct
 * from — UI shows "0/max used" forever and chat/OCR deductions silently fail.
 */
export async function getAiCredits(userId: string): Promise<AiCredits | null> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('ai_credits')
    .select('*')
    .eq('user_id', userId)
    .gte('period_end', new Date().toISOString())
    .order('period_start', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Error fetching AI credits:', error);
    return null;
  }

  if (data) {
    return data as AiCredits;
  }

  // No current-period row — roll over a new one.
  return rollOverAiCreditsPeriod(userId);
}

/**
 * Create the current-month ai_credits row using the user's subscription tier
 * limits. Idempotent — handles the race where two parallel reads both insert.
 */
async function rollOverAiCreditsPeriod(userId: string): Promise<AiCredits | null> {
  const admin = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: sub } = await (admin as any)
    .from('subscriptions')
    .select('tier')
    .eq('user_id', userId)
    .single();

  if (!sub?.tier) {
    return null;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: limitsRows } = await (admin.rpc as any)('get_tier_limits', { tier_name: sub.tier });
  const limits = Array.isArray(limitsRows) ? limitsRows[0] : limitsRows;
  const monthly = Number(limits?.ai_credits_monthly ?? 0);
  if (!monthly) {
    return null;
  }

  // Month-aligned UTC period boundaries — matches signup trigger behavior.
  const now = new Date();
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: inserted, error: insertError } = await (admin as any)
    .from('ai_credits')
    .insert({
      user_id: userId,
      credits_remaining: monthly,
      credits_monthly_allocation: monthly,
      period_start: periodStart.toISOString(),
      period_end: periodEnd.toISOString(),
    })
    .select('*')
    .single();

  if (!insertError) {
    return inserted as AiCredits;
  }

  // Race lost (another request inserted first). Re-select.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existing } = await (admin as any)
    .from('ai_credits')
    .select('*')
    .eq('user_id', userId)
    .gte('period_end', new Date().toISOString())
    .order('period_start', { ascending: false })
    .limit(1)
    .maybeSingle();

  return (existing as AiCredits | null) ?? null;
}

export interface DetailedUsage {
  storageBreakdown: {
    documents: { bytes: number; count: number };
    imaging: { bytes: number; count: number };
    medications: { bytes: number };
    avatars: { bytes: number };
    thumbnails: { bytes: number };
  };
  aiOperations: {
    documentsProcessed: number;
    totalCreditsUsed: number;
    pagesProcessed: number;
  };
  shareViews: {
    totalViews: number;
  };
}

/**
 * Get detailed usage breakdown for a user.
 * Aggregates storage per bucket, AI operation stats, and share view counts.
 */
export async function getDetailedUsage(userId: string): Promise<DetailedUsage> {
  const supabase = await createAdminClient();

  // Run all queries in parallel
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any;

  const [storageResult, aiTransactionsResult, pagesResult, shareViewsResult] = await Promise.all([
    // 1. Storage breakdown (already have per-bucket data)
    sb
      .from('storage_usage')
      .select('documents_bytes, documents_count, imaging_bytes, imaging_studies_count, medications_bytes, avatars_bytes, thumbnails_bytes')
      .eq('user_id', userId)
      .single(),

    // 2. AI credit transactions: count OCR ops + sum credits
    sb
      .from('ai_credit_transactions')
      .select('credits_used, operation')
      .eq('user_id', userId),

    // 3. Processing jobs: sum pagesProcessed from completed OCR jobs for user's documents
    sb
      .from('processing_jobs')
      .select('result, documents!inner(profile_id, profiles!inner(user_id))')
      .eq('job_type', 'ocr')
      .eq('status', 'completed')
      .not('document_id', 'is', null)
      .eq('documents.profiles.user_id', userId),

    // 4. Share views: count access logs by joining shares → case_studies → user
    sb
      .from('share_access_logs')
      .select('id, shares!inner(case_study_id, case_studies!inner(created_by_user_id))', { count: 'exact', head: true })
      .eq('shares.case_studies.created_by_user_id', userId),
  ]);

  // Parse storage
  const storage = storageResult.data;
  const storageBreakdown = {
    documents: {
      bytes: Number(storage?.documents_bytes ?? 0),
      count: Number(storage?.documents_count ?? 0),
    },
    imaging: {
      bytes: Number(storage?.imaging_bytes ?? 0),
      count: Number(storage?.imaging_studies_count ?? 0),
    },
    medications: { bytes: Number(storage?.medications_bytes ?? 0) },
    avatars: { bytes: Number(storage?.avatars_bytes ?? 0) },
    thumbnails: { bytes: Number(storage?.thumbnails_bytes ?? 0) },
  };

  // Parse AI transactions
  const transactions = (aiTransactionsResult.data ?? []) as Array<{ credits_used: number; operation: string }>;
  const documentsProcessed = transactions.filter((t) => t.operation === 'ocr').length;
  const totalCreditsUsed = transactions.reduce((sum, t) => sum + t.credits_used, 0);

  // Parse pages processed from processing job results
  // Filter to only user's documents by checking if the processing_jobs are for the user's documents
  let pagesProcessed = 0;
  if (pagesResult.data) {
    for (const job of pagesResult.data as Array<{ result: Record<string, unknown> | null }>) {
      if (job.result && typeof job.result === 'object') {
        pagesProcessed += Number((job.result as Record<string, unknown>).pagesProcessed ?? 0);
      }
    }
  }

  // Parse share views (count from join query)
  const totalViews = Number(shareViewsResult.count ?? 0);

  return {
    storageBreakdown,
    aiOperations: {
      documentsProcessed,
      totalCreditsUsed,
      pagesProcessed,
    },
    shareViews: {
      totalViews,
    },
  };
}
