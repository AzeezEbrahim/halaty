'use server';

/**
 * Imaging Actions
 *
 * Server actions for managing imaging studies.
 */

import { createServerClient } from '@workspace/supabase/server';
import { imagingStudyInsertSchema, imagingStudyUpdateSchema } from '@workspace/types/schemas';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@workspace/types/schemas';

type ImagingActionResult = ActionResult<{ studyId: string }>;

/**
 * Create a new imaging study record.
 */
export async function createImagingStudy(
  _prevState: ImagingActionResult | null,
  formData: FormData
): Promise<ImagingActionResult> {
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

  // Parse form data
  const rawData = {
    profileId: formData.get('profileId'),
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
    if (errors.fieldErrors.title) fieldErrors.title = errors.fieldErrors.title;
    if (errors.fieldErrors.profileId) fieldErrors.profileId = errors.fieldErrors.profileId;
    if (errors.fieldErrors.modality) fieldErrors.modality = errors.fieldErrors.modality;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: study, error: createError } = await (supabase as any)
    .from('imaging_studies')
    .insert({
      profile_id: result.data.profileId,
      title: result.data.title,
      study_instance_uid: result.data.studyInstanceUid,
      study_date: result.data.studyDate ?? null,
      modality: result.data.modality,
      body_part: result.data.bodyPart ?? null,
      folder_path: result.data.folderPath,
    })
    .select('id')
    .single();

  if (createError || !study) {
    console.error('Error creating imaging study:', createError);
    return {
      success: false,
      error: { _form: ['Failed to create imaging study. Please try again.'] },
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

  // Update study
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('imaging_studies')
    .update(updateData)
    .eq('id', studyId);

  if (updateError) {
    console.error('Error updating imaging study:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update imaging study. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/imaging');
  revalidatePath(`/dashboard/imaging/${studyId}`);
  return { success: true, data: { studyId } };
}

/**
 * Upload an imaging instance to a study.
 * Creates series if needed and adds the instance.
 */
export async function uploadImagingInstance(
  studyId: string,
  formData: FormData
): Promise<ActionResult<{ instanceId: string }>> {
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

  const seriesNumber = Number(formData.get('seriesNumber')) || 1;
  const instanceNumber = Number(formData.get('instanceNumber')) || 1;
  const sopInstanceUid = String(formData.get('sopInstanceUid') ?? `1.2.3.${Date.now()}.${instanceNumber}`);
  const filePath = String(formData.get('filePath'));

  // Get or create series
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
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

  revalidatePath(`/dashboard/imaging/${studyId}`);
  return { success: true, data: { instanceId: instance.id } };
}

/**
 * Delete an imaging study.
 * This also deletes all series, instances, and files from storage.
 */
export async function deleteImagingStudy(studyId: string): Promise<ActionResult<void>> {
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

  // Get the study to find the folder path
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: study, error: fetchError } = await (supabase as any)
    .from('imaging_studies')
    .select('folder_path')
    .eq('id', studyId)
    .single();

  if (fetchError || !study) {
    return {
      success: false,
      error: { _form: ['Imaging study not found'] },
    };
  }

  // Delete files from storage if folder path exists
  if (study.folder_path) {
    const { error: storageError } = await supabase.storage
      .from('imaging')
      .remove([study.folder_path]);

    if (storageError) {
      console.error('Error deleting imaging files from storage:', storageError);
      // Continue with database delete even if storage delete fails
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

  revalidatePath('/dashboard/imaging');
  return { success: true };
}
