'use server';

/**
 * Imaging Actions
 *
 * Server actions for managing imaging studies.
 */

import { createServerClient } from '@workspace/supabase/server';
import { requireVerifiedUser } from '@/lib/auth/require-verified-user';
import { imagingStudyInsertSchema, imagingStudyUpdateSchema } from '@workspace/types/schemas';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@workspace/types/schemas';
import { updateStorageUsageForCurrentUser } from '@/lib/storage/usage';
import { checkImagingLimit, checkStorageLimit, checkProfileRestriction } from '@/lib/queries/limits';

type ImagingActionResult = ActionResult<{ studyId: string }>;

/**
 * Create a new imaging study record.
 */
export async function createImagingStudy(
  _prevState: ImagingActionResult | null,
  formData: FormData
): Promise<ImagingActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to create an imaging study'] },
    };
  }

  // Check imaging limit
  const limitCheck = await checkImagingLimit(authUser.id);
  if (!limitCheck.allowed) {
    return {
      success: false,
      error: { _form: [`Imaging study limit reached (${limitCheck.current}/${limitCheck.max}). Upgrade your plan to add more imaging studies.`] },
    };
  }

  // Parse form data (need profileId early for restriction check)
  const rawProfileId = formData.get('profileId') as string;
  if (rawProfileId) {
    const restriction = await checkProfileRestriction(authUser.id, rawProfileId);
    if (restriction.restricted) {
      return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
    }
  }

  const rawData = {
    profileId: rawProfileId,
    title: formData.get('title'),
    studyInstanceUid: formData.get('studyInstanceUid') ?? `1.2.3.${Date.now()}`,
    studyDate: formData.get('studyDate') || null,
    modality: formData.get('modality'),
    bodyPart: formData.get('bodyPart') || null,
    folderPath: formData.get('folderPath') ?? '',
  };

  // Validate
  const result = imagingStudyInsertSchema.safeParse(rawData);
  if (!result.success) {
    const errors = result.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    // Map all field errors
    for (const [key, value] of Object.entries(errors.fieldErrors)) {
      if (value && value.length > 0) {
        fieldErrors[key] = value;
      }
    }
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    // If no specific field errors mapped, add a generic message
    if (Object.keys(fieldErrors).length === 0) {
      fieldErrors._form = ['Validation failed. Please check your input.'];
    }
    console.error('[createImagingStudy] Validation error:', JSON.stringify(fieldErrors));
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Verify profile belongs to user
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: profileError } = await (supabase as any)
    .from('profiles')
    .select('user_id')
    .eq('id', result.data.profileId)
    .single();

  if (profileError || !profile) {
    return {
      success: false,
      error: { _form: ['Profile not found'] },
    };
  }

  // Create study
  const insertData = {
    profile_id: result.data.profileId,
    title: result.data.title,
    study_instance_uid: result.data.studyInstanceUid,
    study_date: result.data.studyDate ?? null,
    modality: result.data.modality,
    body_part: result.data.bodyPart ?? null,
    folder_path: result.data.folderPath,
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: study, error: createError } = await (supabase as any)
    .from('imaging_studies')
    .insert(insertData)
    .select('id')
    .single();

  if (createError || !study) {
    console.error('[createImagingStudy] Error creating imaging study:', createError);
    // Detect unique constraint violation
    const isDuplicate = createError?.code === '23505' || createError?.message?.includes('duplicate');
    return {
      success: false,
      error: {
        _form: [isDuplicate
          ? 'This imaging study already exists. It may have been uploaded previously.'
          : 'Failed to create imaging study. Please try again.'],
      },
    };
  }

  revalidatePath('/dashboard/imaging');
  return { success: true, data: { studyId: study.id } };
}

/**
 * Update an existing imaging study.
 */
export async function updateImagingStudy(
  studyId: string,
  _prevState: ImagingActionResult | null,
  formData: FormData
): Promise<ImagingActionResult> {
  await requireVerifiedUser();
  // If studyId is not provided as first arg, try to get it from formData
  const actualStudyId = studyId || (formData.get('studyId') as string);

  if (!actualStudyId) {
    console.error('[updateImagingStudy] No studyId provided');
    return {
      success: false,
      error: { _form: ['Study ID is required'] },
    };
  }

  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to update an imaging study'] },
    };
  }

  // Parse form data
  const rawData: Record<string, unknown> = {};

  const title = formData.get('title');
  if (title) rawData.title = title;

  const studyDate = formData.get('studyDate');
  if (studyDate !== null) rawData.studyDate = studyDate || null;

  const bodyPart = formData.get('bodyPart');
  if (bodyPart !== null) rawData.bodyPart = bodyPart || null;

  // Validate
  const result = imagingStudyUpdateSchema.safeParse(rawData);
  if (!result.success) {
    console.error('[updateImagingStudy] Validation failed:', result.error.flatten());
    const errors = result.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.title) fieldErrors.title = errors.fieldErrors.title;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Build update object with snake_case keys
  const updateData: Record<string, unknown> = {};
  if (result.data.title !== undefined) updateData.title = result.data.title;
  if (result.data.studyDate !== undefined) updateData.study_date = result.data.studyDate;
  if (result.data.bodyPart !== undefined) updateData.body_part = result.data.bodyPart;

  // Nothing to update
  if (Object.keys(updateData).length === 0) {
    return { success: true, data: { studyId: actualStudyId } };
  }

  // Verify user owns this study via profile ownership (RLS also enforces this)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existingStudy, error: fetchError } = await (supabase as any)
    .from('imaging_studies')
    .select('id, profile_id, profiles!inner(user_id)')
    .eq('id', actualStudyId)
    .single();

  if (fetchError || !existingStudy) {
    return {
      success: false,
      error: { _form: ['Imaging study not found or access denied'] },
    };
  }

  // Update study (RLS ensures only owned profiles' studies can be updated)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('imaging_studies')
    .update(updateData)
    .eq('id', actualStudyId)
    .select('id')
    .single();

  if (updateError) {
    console.error('[updateImagingStudy] Error updating imaging study:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update imaging study. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/imaging');
  revalidatePath(`/dashboard/imaging/${actualStudyId}`);
  return { success: true, data: { studyId: actualStudyId } };
}

/**
 * Upload an imaging instance to a study.
 * Creates series if needed and adds the instance.
 */
export async function uploadImagingInstance(
  studyId: string,
  formData: FormData
): Promise<ActionResult<{ instanceId: string }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to upload imaging'] },
    };
  }

  // Fetch study to get profile_id for restriction + limit checks
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: study, error: studyError } = await (supabase as any)
    .from('imaging_studies')
    .select('id, profile_id')
    .eq('id', studyId)
    .single();

  if (studyError || !study) {
    return { success: false, error: { _form: ['Imaging study not found'] } };
  }

  // Check profile restriction
  const restriction = await checkProfileRestriction(authUser.id, study.profile_id);
  if (restriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  // Check imaging limit
  const imagingLimitCheck = await checkImagingLimit(authUser.id);
  if (!imagingLimitCheck.allowed) {
    return { success: false, error: { _form: [`Imaging study limit reached (${imagingLimitCheck.current}/${imagingLimitCheck.max}). Upgrade your plan.`] } };
  }

  const seriesNumber = Number(formData.get('seriesNumber')) || 1;
  const instanceNumber = Number(formData.get('instanceNumber')) || 1;
  const sopInstanceUid = String(formData.get('sopInstanceUid') ?? `1.2.3.${Date.now()}.${instanceNumber}`);
  const filePath = String(formData.get('filePath'));

  // Security: verify filePath belongs to the authenticated user
  if (!filePath.startsWith(`${authUser.id}/`)) {
    return { success: false, error: { _form: ['Invalid file path'] } };
  }

  // Check storage limit
  const fileSizeBytes = Number(formData.get('fileSizeBytes')) || 0;
  const storageCheck = await checkStorageLimit(authUser.id, fileSizeBytes);
  if (!storageCheck.allowed) {
    return { success: false, error: { _form: ['Storage limit reached. Upgrade your plan for more storage.'] } };
  }

  // Get or create series
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, prefer-const
  let { data: series, error: seriesError } = await (supabase as any)
    .from('imaging_series')
    .select('id')
    .eq('study_id', studyId)
    .eq('series_number', seriesNumber)
    .single();

  if (seriesError || !series) {
    // Create series
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: newSeries, error: createSeriesError } = await (supabase as any)
      .from('imaging_series')
      .insert({
        study_id: studyId,
        series_instance_uid: `1.2.3.${Date.now()}.${seriesNumber}`,
        series_number: seriesNumber,
        modality: formData.get('modality') ?? 'other',
      })
      .select('id')
      .single();

    if (createSeriesError || !newSeries) {
      console.error('Error creating imaging series:', createSeriesError);
      return {
        success: false,
        error: { _form: ['Failed to create imaging series'] },
      };
    }

    series = newSeries;
  }

  // Create instance
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: instance, error: instanceError } = await (supabase as any)
    .from('imaging_instances')
    .insert({
      series_id: series.id,
      sop_instance_uid: sopInstanceUid,
      instance_number: instanceNumber,
      file_path: filePath,
    })
    .select('id')
    .single();

  if (instanceError || !instance) {
    console.error('Error creating imaging instance:', instanceError);
    return {
      success: false,
      error: { _form: ['Failed to create imaging instance'] },
    };
  }

  // Recalculate storage usage so the billing/usage UI reflects the new bytes.
  // Documents and voice-notes already do this; imaging was missing → storage
  // showed 0 B even after large DICOM uploads.
  await updateStorageUsageForCurrentUser(supabase);

  revalidatePath(`/dashboard/imaging/${studyId}`);
  return { success: true, data: { instanceId: instance.id } };
}

/**
 * Delete an imaging study.
 * This also deletes all series, instances, and files from storage.
 */
export async function deleteImagingStudy(studyId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to delete an imaging study'] },
    };
  }

  // Verify study exists and is accessible
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: study, error: fetchError } = await (supabase as any)
    .from('imaging_studies')
    .select('id')
    .eq('id', studyId)
    .single();

  if (fetchError || !study) {
    return {
      success: false,
      error: { _form: ['Imaging study not found'] },
    };
  }

  // Collect file paths for all instances in this study
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: seriesRows, error: seriesError } = await (supabase as any)
    .from('imaging_series')
    .select('id')
    .eq('study_id', studyId);

  if (seriesError) {
    console.error('Error fetching imaging series:', seriesError);
  }

  const seriesIds = (seriesRows ?? []).map((s: { id: string }) => s.id);

  if (seriesIds.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: instanceRows, error: instanceError } = await (supabase as any)
      .from('imaging_instances')
      .select('file_path')
      .in('series_id', seriesIds);

    if (instanceError) {
      console.error('Error fetching imaging instances:', instanceError);
    } else {
      const filePaths = (instanceRows ?? [])
        .map((row: { file_path: string }) => row.file_path)
        .filter(Boolean);

      if (filePaths.length > 0) {
        const { error: storageError } = await supabase.storage
          .from('imaging')
          .remove(filePaths);

        if (storageError) {
          console.error('Error deleting imaging files from storage:', storageError);
          // Continue with database delete even if storage delete fails
        }
      }
    }
  }

  // Delete the study (cascades to series and instances via FK)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: deleteError } = await (supabase as any)
    .from('imaging_studies')
    .delete()
    .eq('id', studyId);

  if (deleteError) {
    console.error('Error deleting imaging study:', deleteError);
    return {
      success: false,
      error: { _form: ['Failed to delete imaging study. Please try again.'] },
    };
  }

  await updateStorageUsageForCurrentUser(supabase);
  revalidatePath('/dashboard/imaging');
  return { success: true };
}

/**
 * Batch create series and instances for an imaging study.
 * This is called after files are uploaded to storage.
 */
export interface SeriesData {
  seriesInstanceUid: string;
  seriesNumber: number | null;
  seriesDescription: string | null;
  modality: string;
  instances: InstanceData[];
}

export interface InstanceData {
  sopInstanceUid: string;
  instanceNumber: number | null;
  filePath: string;
  width?: number | null;
  height?: number | null;
  sopClassUid?: string | null;
}

/**
 * Check if an imaging study with the given study_instance_uid already exists for a profile.
 * This is a server action that can be called from client components.
 */
export interface DuplicateStudyInfo {
  id: string;
  title: string;
  study_date: string | null;
  modality: string;
  created_at: string;
}

export async function checkDuplicateStudyAction(
  profileId: string,
  studyInstanceUid: string
): Promise<DuplicateStudyInfo | null> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Verify caller is authenticated (RLS also enforces ownership)
  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) return null;

  // Check within the same profile (constraint is now per-profile unique)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('imaging_studies')
    .select('id, title, study_date, modality, created_at')
    .eq('profile_id', profileId)
    .eq('study_instance_uid', studyInstanceUid)
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data as DuplicateStudyInfo;
}

export async function createImagingSeriesAndInstances(
  studyId: string,
  seriesData: SeriesData[]
): Promise<ActionResult<{ seriesCount: number; instanceCount: number }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in'] },
    };
  }

  // Fetch study to get profile_id for restriction check
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: studyRow, error: studyFetchError } = await (supabase as any)
    .from('imaging_studies')
    .select('id, profile_id')
    .eq('id', studyId)
    .single();

  if (studyFetchError || !studyRow) {
    return { success: false, error: { _form: ['Imaging study not found'] } };
  }

  // Check profile restriction
  const restriction = await checkProfileRestriction(authUser.id, studyRow.profile_id);
  if (restriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  // Note: No imaging study limit check here — the study already exists at this point.
  // The limit is enforced in createImagingStudy, not during series/instances creation.

  // Validate file paths belong to the authenticated user
  for (const series of seriesData) {
    for (const instance of series.instances) {
      if (!instance.filePath.startsWith(`${authUser.id}/`)) {
        return { success: false, error: { _form: ['Invalid file path detected'] } };
      }
    }
  }

  // Check storage limit (files already uploaded, but prevent record creation if over limit)
  const storageCheck = await checkStorageLimit(authUser.id, 0);
  if (!storageCheck.allowed) {
    return { success: false, error: { _form: ['Storage limit reached. Upgrade your plan for more storage.'] } };
  }

  let totalSeriesCount = 0;
  let totalInstanceCount = 0;

  for (const series of seriesData) {
    // Create series
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: newSeries, error: seriesError } = await (supabase as any)
      .from('imaging_series')
      .insert({
        study_id: studyId,
        series_instance_uid: series.seriesInstanceUid,
        series_number: series.seriesNumber,
        series_description: series.seriesDescription,
        modality: series.modality,
        image_count: series.instances.length,
      })
      .select('id')
      .single();

    if (seriesError || !newSeries) {
      console.error('Error creating series:', seriesError);
      continue;
    }

    totalSeriesCount++;

    // Create instances for this series
    const instancesData = series.instances.map((instance) => ({
      series_id: newSeries.id,
      sop_instance_uid: instance.sopInstanceUid,
      sop_class_uid: instance.sopClassUid ?? null,
      instance_number: instance.instanceNumber,
      file_path: instance.filePath,
      width: instance.width ?? null,
      height: instance.height ?? null,
    }));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: instancesError } = await (supabase as any)
      .from('imaging_instances')
      .insert(instancesData);

    if (instancesError) {
      console.error('Error creating instances:', instancesError);
    } else {
      totalInstanceCount += series.instances.length;
    }
  }

  // Update study counts
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (supabase as any)
    .from('imaging_studies')
    .update({
      series_count: totalSeriesCount,
      image_count: totalInstanceCount,
    })
    .eq('id', studyId);

  revalidatePath(`/dashboard/imaging/${studyId}`);
  revalidatePath('/dashboard/imaging');

  await updateStorageUsageForCurrentUser(supabase);
  return {
    success: true,
    data: { seriesCount: totalSeriesCount, instanceCount: totalInstanceCount },
  };
}
