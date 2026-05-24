'use server';

/**
 * Lab Result Actions
 *
 * Server actions for editing, confirming, and AI-fixing lab results.
 */

import { createServerClient } from '@workspace/supabase/server';
import { requireVerifiedUser } from '@/lib/auth/require-verified-user';
import { labResultUpdateSchema } from '@workspace/types/schemas';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@workspace/types/schemas';
import { deepAnalyze, fixLabResult, fixLabResultsBatch, renormalizeLabResult, renormalizeLabResultsBatch } from '@/lib/ai/client';
import { isAIServiceConfigured } from '@/lib/ai';
import type { LabResultSuggestion } from '@/lib/ai/client';

/**
 * Update a lab result (value, unit, ref range, status).
 * Auto-computes is_abnormal from value vs ref range if not explicitly overridden.
 * Sets verified_by_user = true. Re-normalizes after value changes.
 */
export async function updateLabResult(
  labResultId: string,
  input: Record<string, unknown>,
): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) {
    return { success: false, error: { _form: ['You must be logged in'] } };
  }

  // Validate input
  const parsed = labResultUpdateSchema.safeParse(input);
  if (!parsed.success) {
    const errors = parsed.error.flatten();
    return { success: false, error: { _form: errors.formErrors.length > 0 ? errors.formErrors : ['Validation failed'] } };
  }

  // Verify the lab result exists and user owns it (via RLS)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existing, error: fetchError } = await (supabase as any)
    .from('lab_results')
    .select('id, document_id, value, reference_min, reference_max')
    .eq('id', labResultId)
    .single();

  if (fetchError || !existing) {
    return { success: false, error: { _form: ['Lab result not found or access denied'] } };
  }

  // Build update object
  const updateData: Record<string, unknown> = {};
  const data = parsed.data;

  if (data.value !== undefined) updateData.value = data.value;
  if (data.unit !== undefined) updateData.unit = data.unit;
  if (data.referenceMin !== undefined) updateData.reference_min = data.referenceMin;
  if (data.referenceMax !== undefined) updateData.reference_max = data.referenceMax;
  if (data.isCritical !== undefined) updateData.is_critical = data.isCritical;
  if (data.testDate !== undefined) updateData.test_date = data.testDate;
  if (data.needsReview !== undefined) updateData.needs_review = data.needsReview;
  if (data.aiNotes !== undefined) updateData.ai_notes = data.aiNotes;

  // Auto-compute is_abnormal if not explicitly set
  if (data.isAbnormal !== undefined) {
    updateData.is_abnormal = data.isAbnormal;
  } else if (data.value !== undefined || data.referenceMin !== undefined || data.referenceMax !== undefined) {
    const value = data.value ?? existing.value;
    const refMin = data.referenceMin !== undefined ? data.referenceMin : existing.reference_min;
    const refMax = data.referenceMax !== undefined ? data.referenceMax : existing.reference_max;
    if (value != null && (refMin != null || refMax != null)) {
      updateData.is_abnormal = (refMin != null && value < refMin) || (refMax != null && value > refMax);
    }
  }

  // Always mark as verified
  updateData.verified_by_user = data.verifiedByUser ?? true;

  // Clear normalization OUTPUT fields when any value field changes
  // They will be re-computed by the renormalize call below
  // NOTE: canonical_name and canonical_unit are NOT cleared — they are the
  // canonical mapping from Layer 4 and are needed by renormalization.
  const valueFieldsChanged = data.value !== undefined || data.unit !== undefined || data.referenceMin !== undefined || data.referenceMax !== undefined;
  if (valueFieldsChanged) {
    updateData.normalized_value = null;
    updateData.original_reference_min = null;
    updateData.original_reference_max = null;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('lab_results')
    .update(updateData)
    .eq('id', labResultId);

  if (updateError) {
    console.error('Error updating lab result:', updateError);
    return { success: false, error: { _form: ['Failed to update lab result'] } };
  }

  // Re-normalize after value edits (re-applies unit conversion using existing canonical mapping)
  if (valueFieldsChanged && isAIServiceConfigured()) {
    try {
      await renormalizeLabResult(labResultId);
    } catch (e) {
      // Non-fatal — raw values are already saved, normalization is a nice-to-have
      console.warn('Re-normalization failed (non-fatal):', e);
    }
  }

  revalidatePath(`/dashboard/documents/${existing.document_id}`);
  return { success: true };
}

/**
 * Confirm a flagged lab result — clears needs_review, marks verified.
 */
export async function confirmLabResult(
  labResultId: string,
): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) {
    return { success: false, error: { _form: ['You must be logged in'] } };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existing, error: fetchError } = await (supabase as any)
    .from('lab_results')
    .select('id, document_id')
    .eq('id', labResultId)
    .single();

  if (fetchError || !existing) {
    return { success: false, error: { _form: ['Lab result not found or access denied'] } };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('lab_results')
    .update({ needs_review: false, verified_by_user: true, ai_notes: null })
    .eq('id', labResultId);

  if (updateError) {
    console.error('Error confirming lab result:', updateError);
    return { success: false, error: { _form: ['Failed to confirm lab result'] } };
  }

  revalidatePath(`/dashboard/documents/${existing.document_id}`);
  return { success: true };
}

/**
 * Request AI fix for a single flagged lab result.
 * Calls the Python AI service to re-verify against the source image.
 */
export async function requestAIFix(
  labResultId: string,
  documentId: string,
): Promise<ActionResult<{ suggestions: LabResultSuggestion[] }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) {
    return { success: false, error: { _form: ['You must be logged in'] } };
  }

  if (!isAIServiceConfigured()) {
    return { success: false, error: { _form: ['AI service is not configured'] } };
  }

  // Verify access via RLS
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existing, error: fetchError } = await (supabase as any)
    .from('lab_results')
    .select('id')
    .eq('id', labResultId)
    .single();

  if (fetchError || !existing) {
    return { success: false, error: { _form: ['Lab result not found or access denied'] } };
  }

  try {
    const result = await fixLabResult(labResultId, documentId);
    return { success: true, data: { suggestions: result.suggestions } };
  } catch (error) {
    console.error('AI fix failed:', error);
    return { success: false, error: { _form: ['AI fix failed. Please try again.'] } };
  }
}

/**
 * Request AI fix for multiple flagged lab results in batch.
 */
export async function requestAIFixBatch(
  documentId: string,
  labResultIds: string[],
): Promise<ActionResult<{ suggestions: LabResultSuggestion[] }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) {
    return { success: false, error: { _form: ['You must be logged in'] } };
  }

  if (!isAIServiceConfigured()) {
    return { success: false, error: { _form: ['AI service is not configured'] } };
  }

  // Verify access to document via RLS
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: doc, error: docError } = await (supabase as any)
    .from('documents')
    .select('id')
    .eq('id', documentId)
    .single();

  if (docError || !doc) {
    return { success: false, error: { _form: ['Document not found or access denied'] } };
  }

  // Verify all lab result IDs belong to this document
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: ownedResults } = await (supabase as any)
    .from('lab_results')
    .select('id')
    .in('id', labResultIds)
    .eq('document_id', documentId);

  const ownedIds = new Set((ownedResults ?? []).map((r: { id: string }) => r.id));
  const validatedIds = labResultIds.filter((id) => ownedIds.has(id));
  if (validatedIds.length === 0) {
    return { success: false, error: { _form: ['No valid lab results found for this document'] } };
  }

  try {
    const result = await fixLabResultsBatch(documentId, validatedIds);
    return { success: true, data: { suggestions: result.suggestions } };
  } catch (error) {
    console.error('Batch AI fix failed:', error);
    return { success: false, error: { _form: ['Batch AI fix failed. Please try again.'] } };
  }
}

/**
 * Request deep analysis — full-document vision verification of all lab results.
 */
export async function requestDeepAnalyze(
  documentId: string,
): Promise<ActionResult<{ suggestions: LabResultSuggestion[] }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) {
    return { success: false, error: { _form: ['You must be logged in'] } };
  }

  if (!isAIServiceConfigured()) {
    return { success: false, error: { _form: ['AI service is not configured'] } };
  }

  // Verify access to document via RLS
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: doc, error: docError } = await (supabase as any)
    .from('documents')
    .select('id')
    .eq('id', documentId)
    .single();

  if (docError || !doc) {
    return { success: false, error: { _form: ['Document not found or access denied'] } };
  }

  try {
    const result = await deepAnalyze(documentId);
    return { success: true, data: { suggestions: result.suggestions } };
  } catch (error) {
    console.error('Deep analyze failed:', error);
    return { success: false, error: { _form: ['Deep analysis failed. Please try again.'] } };
  }
}

/**
 * Batch update multiple lab results (e.g. accept all AI suggestions).
 * Loops individual updates, revalidates once at the end.
 */
export async function batchUpdateLabResults(
  updates: Array<{ labResultId: string; input: Record<string, unknown> }>,
): Promise<ActionResult<{ updated: number }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) {
    return { success: false, error: { _form: ['You must be logged in'] } };
  }

  if (!updates.length || updates.length > 100) {
    return { success: false, error: { _form: ['Invalid number of updates (1-100)'] } };
  }

  let documentId: string | null = null;
  let updatedCount = 0;
  const needsRenormalize: string[] = [];

  for (const { labResultId, input } of updates) {
    const parsed = labResultUpdateSchema.safeParse(input);
    if (!parsed.success) continue;

    const data = parsed.data;
    const updateData: Record<string, unknown> = {};

    if (data.value !== undefined) updateData.value = data.value;
    if (data.unit !== undefined) updateData.unit = data.unit;
    if (data.referenceMin !== undefined) updateData.reference_min = data.referenceMin;
    if (data.referenceMax !== undefined) updateData.reference_max = data.referenceMax;
    if (data.isAbnormal !== undefined) updateData.is_abnormal = data.isAbnormal;
    if (data.isCritical !== undefined) updateData.is_critical = data.isCritical;
    if (data.needsReview !== undefined) updateData.needs_review = data.needsReview;
    if (data.aiNotes !== undefined) updateData.ai_notes = data.aiNotes;
    updateData.verified_by_user = true;

    // Clear normalization OUTPUT fields (preserve canonical_name/canonical_unit for renormalization)
    const valueFieldsChanged = data.value !== undefined || data.unit !== undefined || data.referenceMin !== undefined || data.referenceMax !== undefined;
    if (valueFieldsChanged) {
      updateData.normalized_value = null;
      updateData.original_reference_min = null;
      updateData.original_reference_max = null;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: existing, error: fetchError } = await (supabase as any)
      .from('lab_results')
      .select('id, document_id')
      .eq('id', labResultId)
      .single();

    if (fetchError || !existing) continue;
    if (!documentId) documentId = existing.document_id;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: updateError } = await (supabase as any)
      .from('lab_results')
      .update(updateData)
      .eq('id', labResultId);

    if (!updateError) {
      updatedCount++;
      if (valueFieldsChanged) needsRenormalize.push(labResultId);
    }
  }

  // Re-normalize all edited lab results in batch
  if (needsRenormalize.length > 0 && isAIServiceConfigured()) {
    try {
      await renormalizeLabResultsBatch(needsRenormalize);
    } catch (e) {
      console.warn('Batch re-normalization failed (non-fatal):', e);
    }
  }

  if (documentId) {
    revalidatePath(`/dashboard/documents/${documentId}`);
  }

  return { success: true, data: { updated: updatedCount } };
}


/**
 * Delete a single lab result row (used by document AI section to remove an extracted entry).
 */
export async function deleteLabResult(labResultId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) {
    return { success: false, error: { _form: ['You must be logged in'] } };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existing, error: fetchError } = await (supabase as any)
    .from('lab_results')
    .select('id, document_id')
    .eq('id', labResultId)
    .single();

  if (fetchError || !existing) {
    return { success: false, error: { _form: ['Lab result not found or access denied'] } };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: deleteError } = await (supabase as any)
    .from('lab_results')
    .delete()
    .eq('id', labResultId);

  if (deleteError) {
    console.error('Error deleting lab result:', deleteError);
    return { success: false, error: { _form: ['Failed to delete lab result'] } };
  }

  if (existing.document_id) {
    revalidatePath(`/dashboard/documents/${existing.document_id}`);
  }
  return { success: true };
}

/**
 * Delete a single vital sign row.
 */
export async function deleteVitalSign(vitalSignId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) {
    return { success: false, error: { _form: ['You must be logged in'] } };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existing, error: fetchError } = await (supabase as any)
    .from('vital_signs')
    .select('id, document_id')
    .eq('id', vitalSignId)
    .single();

  if (fetchError || !existing) {
    return { success: false, error: { _form: ['Vital sign not found or access denied'] } };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: deleteError } = await (supabase as any)
    .from('vital_signs')
    .delete()
    .eq('id', vitalSignId);

  if (deleteError) {
    console.error('Error deleting vital sign:', deleteError);
    return { success: false, error: { _form: ['Failed to delete vital sign'] } };
  }

  if (existing.document_id) {
    revalidatePath(`/dashboard/documents/${existing.document_id}`);
  }
  return { success: true };
}

/**
 * Delete a single diagnosis row.
 */
export async function deleteDiagnosis(diagnosisId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) {
    return { success: false, error: { _form: ['You must be logged in'] } };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existing, error: fetchError } = await (supabase as any)
    .from('diagnoses')
    .select('id, document_id')
    .eq('id', diagnosisId)
    .single();

  if (fetchError || !existing) {
    return { success: false, error: { _form: ['Diagnosis not found or access denied'] } };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: deleteError } = await (supabase as any)
    .from('diagnoses')
    .delete()
    .eq('id', diagnosisId);

  if (deleteError) {
    console.error('Error deleting diagnosis:', deleteError);
    return { success: false, error: { _form: ['Failed to delete diagnosis'] } };
  }

  if (existing.document_id) {
    revalidatePath(`/dashboard/documents/${existing.document_id}`);
  }
  return { success: true };
}

