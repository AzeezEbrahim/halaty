'use server';

/**
 * Medication Actions
 *
 * Server actions for managing medications.
 */

import { createServerClient } from '@workspace/supabase/server';
import { requireVerifiedUser } from '@/lib/auth/require-verified-user';
import {
  medicationInsertSchema,
  medicationUpdateSchema,
  medicationToggleActiveSchema,
} from '@workspace/types/schemas';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@workspace/types/schemas';
import {
  MEDICATION_ALLOWED_MIME_TYPES,
  MEDICATION_MAX_SIZE_BYTES,
} from '@/lib/storage/constraints';
import { updateStorageUsageForCurrentUser } from '@/lib/storage/usage';
import { getHumanReadableLimit, STORAGE_BUCKETS } from '@workspace/supabase/storage';
import { getMedicationPath } from '@workspace/supabase/storage';
import { checkMedicationLimit, checkStorageLimit, checkProfileRestriction } from '@/lib/queries/limits';

type MedicationActionResult = ActionResult<{ medicationId: string }>;

/**
 * Create a new medication record.
 */
export async function createMedication(
  _prevState: MedicationActionResult | null,
  formData: FormData
): Promise<MedicationActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to create a medication'] },
    };
  }

  // Parse form data
  const rawDosageAmount = formData.get('dosageAmount');
  const rawFrequencyCount = formData.get('frequencyCount');
  const rawData = {
    profileId: formData.get('profileId'),
    name: formData.get('name'),
    dosageAmount: rawDosageAmount ? Number(rawDosageAmount) : null,
    dosageUnit: formData.get('dosageUnit') || null,
    frequencyCount: rawFrequencyCount ? Number(rawFrequencyCount) : null,
    frequencyUnit: formData.get('frequencyUnit') || null,
    instructions: formData.get('instructions') || '',
    prescribedBy: formData.get('prescribedBy') || null,
    prescribedFor: formData.get('prescribedFor') || null,
    startDate: formData.get('startDate') || null,
    endDate: formData.get('endDate') || null,
    isActive: formData.get('isActive') !== 'false',
    photoPath: formData.get('photoPath') || null,
    prescriptionDocumentId: formData.get('prescriptionDocumentId') || null,
    relatedImagingId: formData.get('relatedImagingId') || null,
  };

  // Validate
  const result = medicationInsertSchema.safeParse(rawData);
  if (!result.success) {
    const errors = result.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.name) fieldErrors.name = errors.fieldErrors.name;
    if (errors.fieldErrors.profileId) fieldErrors.profileId = errors.fieldErrors.profileId;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Check profile restriction
  const restriction = await checkProfileRestriction(authUser.id, result.data.profileId);
  if (restriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  // Verify profile belongs to user (RLS enforces ownership; this is defense-in-depth)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: profileError } = await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('id', result.data.profileId)
    .single();

  if (profileError || !profile) {
    return {
      success: false,
      error: { _form: ['Profile not found or access denied'] },
    };
  }

  // Check medication limit
  const limitCheck = await checkMedicationLimit(authUser.id);
  if (!limitCheck.allowed) {
    return {
      success: false,
      error: { _form: [`Medication limit reached (${limitCheck.current}/${limitCheck.max}). Upgrade your plan to add more medications.`] },
    };
  }

  // Create medication
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: medication, error: createError } = await (supabase as any)
    .from('medications')
    .insert({
      profile_id: result.data.profileId,
      name: result.data.name,
      dosage_amount: result.data.dosageAmount ?? null,
      dosage_unit: result.data.dosageUnit ?? null,
      frequency_count: result.data.frequencyUnit === 'as_needed' ? null : (result.data.frequencyCount ?? null),
      frequency_unit: result.data.frequencyUnit ?? null,
      instructions: result.data.instructions,
      prescribed_by: result.data.prescribedBy ?? null,
      prescribed_for: result.data.prescribedFor ?? null,
      start_date: result.data.startDate ?? null,
      end_date: result.data.endDate ?? null,
      is_active: result.data.isActive ?? true,
      photo_path: result.data.photoPath ?? null,
      prescription_document_id: rawData.prescriptionDocumentId ?? null,
      related_imaging_id: rawData.relatedImagingId ?? null,
    })
    .select('id')
    .single();

  if (createError) {
    if (createError.code === '23505') {
      // Unique constraint violation — return the existing medication
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: existing } = await (supabase as any)
        .from('medications')
        .select('id')
        .eq('profile_id', result.data.profileId)
        .eq('name', result.data.name)
        .single();
      if (existing) {
        revalidatePath('/dashboard/medications');
        return { success: true, data: { medicationId: existing.id } };
      }
    }
    console.error('Error creating medication:', createError);
    return {
      success: false,
      error: { _form: [createError.code === '23505' ? 'A medication with this name already exists.' : `Failed to create medication. ${createError.message ?? ''}`] },
    };
  }

  if (!medication) {
    return { success: false, error: { _form: ['Failed to create medication.'] } };
  }

  revalidatePath('/dashboard/medications');
  return { success: true, data: { medicationId: medication.id } };
}

/**
 * Update an existing medication.
 */
export async function updateMedication(
  medicationId: string,
  _prevState: MedicationActionResult | null,
  formData: FormData
): Promise<MedicationActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to update a medication'] },
    };
  }

  // Parse form data
  const rawData: Record<string, unknown> = {};

  const name = formData.get('name');
  if (name) rawData.name = name;

  const dosageAmount = formData.get('dosageAmount');
  if (dosageAmount !== null) rawData.dosageAmount = dosageAmount ? Number(dosageAmount) : null;

  const dosageUnit = formData.get('dosageUnit');
  if (dosageUnit !== null) rawData.dosageUnit = dosageUnit || null;

  const frequencyCount = formData.get('frequencyCount');
  if (frequencyCount !== null) rawData.frequencyCount = frequencyCount ? Number(frequencyCount) : null;

  const frequencyUnit = formData.get('frequencyUnit');
  if (frequencyUnit !== null) rawData.frequencyUnit = frequencyUnit || null;

  const instructions = formData.get('instructions');
  if (instructions !== null) rawData.instructions = instructions;

  const prescribedBy = formData.get('prescribedBy');
  if (prescribedBy !== null) rawData.prescribedBy = prescribedBy || null;

  const prescribedFor = formData.get('prescribedFor');
  if (prescribedFor !== null) rawData.prescribedFor = prescribedFor || null;

  const startDate = formData.get('startDate');
  if (startDate !== null) rawData.startDate = startDate || null;

  const endDate = formData.get('endDate');
  if (endDate !== null) rawData.endDate = endDate || null;

  const photoPath = formData.get('photoPath');
  if (photoPath !== null) rawData.photoPath = photoPath || null;

  const prescriptionDocumentId = formData.get('prescriptionDocumentId');
  if (prescriptionDocumentId !== null) rawData.prescriptionDocumentId = prescriptionDocumentId || null;

  const relatedImagingId = formData.get('relatedImagingId');
  if (relatedImagingId !== null) rawData.relatedImagingId = relatedImagingId || null;

  // Validate
  const result = medicationUpdateSchema.safeParse(rawData);
  if (!result.success) {
    const errors = result.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.name) fieldErrors.name = errors.fieldErrors.name;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Build update object with snake_case keys
  const updateData: Record<string, unknown> = {};
  if (result.data.name !== undefined) updateData.name = result.data.name;
  if (result.data.dosageAmount !== undefined) updateData.dosage_amount = result.data.dosageAmount;
  if (result.data.dosageUnit !== undefined) updateData.dosage_unit = result.data.dosageUnit;
  if (result.data.frequencyUnit !== undefined) {
    updateData.frequency_unit = result.data.frequencyUnit;
    updateData.frequency_count = result.data.frequencyUnit === 'as_needed' ? null : (result.data.frequencyCount ?? null);
  } else if (result.data.frequencyCount !== undefined) {
    updateData.frequency_count = result.data.frequencyCount;
  }
  if (result.data.instructions !== undefined) updateData.instructions = result.data.instructions;
  if (result.data.prescribedBy !== undefined) updateData.prescribed_by = result.data.prescribedBy;
  if (result.data.prescribedFor !== undefined) updateData.prescribed_for = result.data.prescribedFor;
  if (result.data.startDate !== undefined) updateData.start_date = result.data.startDate;
  if (result.data.endDate !== undefined) updateData.end_date = result.data.endDate;
  if (result.data.photoPath !== undefined) updateData.photo_path = result.data.photoPath;
  if (rawData.prescriptionDocumentId !== undefined) updateData.prescription_document_id = rawData.prescriptionDocumentId;
  if (rawData.relatedImagingId !== undefined) updateData.related_imaging_id = rawData.relatedImagingId;

  // Verify ownership via RLS (SELECT before UPDATE)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existing, error: fetchError } = await (supabase as any)
    .from('medications')
    .select('id')
    .eq('id', medicationId)
    .single();

  if (fetchError || !existing) {
    return {
      success: false,
      error: { _form: ['Medication not found'] },
    };
  }

  // Update medication
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('medications')
    .update(updateData)
    .eq('id', medicationId);

  if (updateError) {
    console.error('Error updating medication:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update medication. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/medications');
  return { success: true, data: { medicationId } };
}

/**
 * Toggle medication active status.
 */
export async function toggleMedicationActive(
  medicationId: string,
  isActive: boolean
): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to update a medication'] },
    };
  }

  // Validate
  const result = medicationToggleActiveSchema.safeParse({ isActive });
  if (!result.success) {
    return {
      success: false,
      error: { _form: ['Invalid active status'] },
    };
  }

  // Verify ownership via RLS (SELECT before UPDATE)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existing, error: fetchError } = await (supabase as any)
    .from('medications')
    .select('id')
    .eq('id', medicationId)
    .single();

  if (fetchError || !existing) {
    return {
      success: false,
      error: { _form: ['Medication not found'] },
    };
  }

  // Update medication
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('medications')
    .update({ is_active: result.data.isActive })
    .eq('id', medicationId);

  if (updateError) {
    console.error('Error toggling medication active:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update medication status. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/medications');
  return { success: true };
}

/**
 * Delete a medication.
 */
export async function deleteMedication(medicationId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to delete a medication'] },
    };
  }

  // Get the medication to find any photo path
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: medication, error: fetchError } = await (supabase as any)
    .from('medications')
    .select('photo_path')
    .eq('id', medicationId)
    .single();

  if (fetchError || !medication) {
    return {
      success: false,
      error: { _form: ['Medication not found'] },
    };
  }

  // Delete photo from storage if exists
  if (medication.photo_path) {
    const { error: storageError } = await supabase.storage
      .from('medications')
      .remove([medication.photo_path]);

    if (storageError) {
      console.error('Error deleting medication photo:', storageError);
      // Continue with database delete
    }
  }

  // Delete the medication
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: deleteError } = await (supabase as any)
    .from('medications')
    .delete()
    .eq('id', medicationId);

  if (deleteError) {
    console.error('Error deleting medication:', deleteError);
    return {
      success: false,
      error: { _form: ['Failed to delete medication. Please try again.'] },
    };
  }

  await updateStorageUsageForCurrentUser(supabase);
  revalidatePath('/dashboard/medications');
  return { success: true };
}

/**
 * Upload a photo for a medication.
 */
export async function uploadMedicationPhoto(
  medicationId: string,
  formData: FormData
): Promise<ActionResult<{ photoPath: string }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to upload a photo'] },
    };
  }

  const file = formData.get('photo') as File | null;
  if (!file || file.size === 0) {
    return {
      success: false,
      error: { _form: ['No file provided'] },
    };
  }

  // Validate file type
  if (!(MEDICATION_ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
    return {
      success: false,
      error: { _form: ['Invalid file type. Please upload a JPEG, PNG, or WebP image.'] },
    };
  }

  // Validate file size against bucket limits
  if (file.size > MEDICATION_MAX_SIZE_BYTES) {
    return {
      success: false,
      error: {
        _form: [
          `File too large. Maximum size is ${getHumanReadableLimit(STORAGE_BUCKETS.MEDICATIONS)}.`,
        ],
      },
    };
  }

  // Get medication to find profile_id
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: medication, error: medError } = await (supabase as any)
    .from('medications')
    .select('profile_id')
    .eq('id', medicationId)
    .single();

  if (medError || !medication) {
    return {
      success: false,
      error: { _form: ['Medication not found'] },
    };
  }

  // Check profile restriction
  const restriction = await checkProfileRestriction(authUser.id, medication.profile_id);
  if (restriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  // Check storage limit before upload
  const storageCheck = await checkStorageLimit(authUser.id, file.size);
  if (!storageCheck.allowed) {
    return {
      success: false,
      error: { _form: ['Storage limit reached. Upgrade your plan for more storage.'] },
    };
  }

  // Upload to storage
  const fileExt = file.name.split('.').pop() ?? 'jpg';
  const photoPath = getMedicationPath(authUser.id, medication.profile_id, medicationId, fileExt);

  const { error: uploadError } = await supabase.storage
    .from('medications')
    .upload(photoPath, file, {
      upsert: true,
      contentType: file.type,
    });

  if (uploadError) {
    console.error('Error uploading medication photo:', uploadError);
    return {
      success: false,
      error: { _form: ['Failed to upload photo. Please try again.'] },
    };
  }

  // Update medication with photo path
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('medications')
    .update({ photo_path: photoPath })
    .eq('id', medicationId);

  if (updateError) {
    console.error('Error updating medication photo path:', updateError);
    return {
      success: false,
      error: { _form: ['Photo uploaded but failed to update medication. Please try again.'] },
    };
  }

  await updateStorageUsageForCurrentUser(supabase);
  revalidatePath('/dashboard/medications');
  return { success: true, data: { photoPath } };
}

/**
 * Delete a medication's photo (without deleting the medication itself).
 */
export async function deleteMedicationPhoto(
  medicationId: string
): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to remove a photo'] },
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: medication, error: fetchError } = await (supabase as any)
    .from('medications')
    .select('photo_path, profile_id')
    .eq('id', medicationId)
    .single();

  if (fetchError || !medication) {
    return {
      success: false,
      error: { _form: ['Medication not found'] },
    };
  }

  const restriction = await checkProfileRestriction(authUser.id, medication.profile_id);
  if (restriction.restricted) {
    return {
      success: false,
      error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] },
    };
  }

  if (medication.photo_path) {
    const { error: storageError } = await supabase.storage
      .from('medications')
      .remove([medication.photo_path]);
    if (storageError) {
      console.error('Error deleting medication photo from storage:', storageError);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('medications')
    .update({ photo_path: null })
    .eq('id', medicationId);

  if (updateError) {
    console.error('Error clearing medication photo path:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to remove photo. Please try again.'] },
    };
  }

  await updateStorageUsageForCurrentUser(supabase);
  revalidatePath('/dashboard/medications');
  return { success: true };
}
