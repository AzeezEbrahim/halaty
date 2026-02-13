/**
 * Processing Jobs (internal helper — NOT a server action).
 * Only called server-side from process-document.ts.
 */

import { createAdminClient } from '@workspace/supabase/server';
import type {
  ProcessingJob,
  ProcessingJobInsert,
  ProcessingJobUpdate,
} from '@workspace/types/notification';

export async function createProcessingJob(
  input: ProcessingJobInsert
): Promise<{ job: ProcessingJob | null; error?: string }> {
  const supabase = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('processing_jobs')
    .insert(input)
    .select('*')
    .single();

  if (error) {
    console.error('Error creating processing job:', error);
    return { job: null, error: error.message };
  }

  return { job: data as ProcessingJob };
}

export async function updateProcessingJob(
  jobId: string,
  update: ProcessingJobUpdate
): Promise<{ job: ProcessingJob | null; error?: string }> {
  const supabase = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('processing_jobs')
    .update(update)
    .eq('id', jobId)
    .select('*')
    .single();

  if (error) {
    console.error('Error updating processing job:', error);
    return { job: null, error: error.message };
  }

  return { job: data as ProcessingJob };
}
