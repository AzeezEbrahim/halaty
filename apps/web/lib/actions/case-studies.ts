'use server';

/**
 * Case Studies Actions
 *
 * Server actions for managing case studies and their items.
 */

import { createServerClient } from '@workspace/supabase/server';
import { requireVerifiedUser } from '@/lib/auth/require-verified-user';
import {
  caseStudyInsertSchema,
  caseStudyUpdateSchema,
  caseStudyItemInsertSchema,
  caseStudyItemReorderSchema,
  caseStudyWizardSchema,
} from '@workspace/types/schemas';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@workspace/types/schemas';
import { checkCaseStudyLimit } from '../queries/case-studies';
import { checkCaseStudyRecordLimit, checkProfileRestriction } from '@/lib/queries/limits';
import { getSafeAuthUser } from '@/lib/queries/user';

type CaseStudyActionResult = ActionResult<{ caseStudyId: string }>;
type ItemActionResult = ActionResult<{ itemId: string }>;

/**
 * Create a new case study with optional initial items.
 */
export async function createCaseStudy(
  _prevState: CaseStudyActionResult | null,
  formData: FormData
): Promise<CaseStudyActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to create a case study'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Check limit (passes authUser.id, function handles the lookup internally)
  const limitCheck = await checkCaseStudyLimit(authUser.id);
  if (!limitCheck.allowed) {
    return {
      success: false,
      error: {
        _form: [
          `You have reached your case study limit (${limitCheck.current}/${limitCheck.max}). Please upgrade your plan.`,
        ],
      },
    };
  }

  // Parse form data
  const rawData = {
    profileId: formData.get('profileId'),
    title: formData.get('title'),
    description: formData.get('description') || '',
  };

  // Parse initial items if provided (JSON array of { documentId?, imagingStudyId? })
  const itemsJson = formData.get('items');
  let initialItems: Array<{ documentId?: string; imagingStudyId?: string }> = [];
  if (itemsJson && typeof itemsJson === 'string') {
    try {
      initialItems = JSON.parse(itemsJson);
    } catch {
      // Ignore parse errors, proceed without items
    }
  }

  // Validate
  const result = caseStudyInsertSchema.safeParse(rawData);
  if (!result.success) {
    const errors = result.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.title) fieldErrors.title = errors.fieldErrors.title;
    if (errors.fieldErrors.profileId) fieldErrors.profileId = errors.fieldErrors.profileId;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Verify profile belongs to user (compare with internal user ID)
  const { data: profile, error: profileError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('profiles')
    .select('user_id')
    .eq('id', result.data.profileId)
    .single();

  if (profileError || !profile || profile.user_id !== internalUserId) {
    return {
      success: false,
      error: { _form: ['Profile not found or you do not have access'] },
    };
  }

  // Check profile restriction
  const restriction = await checkProfileRestriction(authUser.id, result.data.profileId);
  if (restriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  // Create case study
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: caseStudy, error: createError } = await (supabase as any)
    .from('case_studies')
    .insert({
      profile_id: result.data.profileId,
      created_by_user_id: internalUserId,
      title: result.data.title,
      description: result.data.description,
    })
    .select('id')
    .single();

  if (createError) {
    // Unique constraint violation = duplicate (same profile + title)
    if (createError.code === '23505') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: existing } = await (supabase as any)
        .from('case_studies')
        .select('id')
        .eq('profile_id', result.data.profileId)
        .eq('title', result.data.title)
        .single();
      if (existing) {
        revalidatePath('/dashboard/case-studies');
        return { success: true, data: { caseStudyId: existing.id } };
      }
    }
    console.error('Error creating case study:', createError);
    return {
      success: false,
      error: { _form: [createError.code === '23505' ? 'A case study with this title already exists.' : 'Failed to create case study. Please try again.'] },
    };
  }

  if (!caseStudy) {
    return {
      success: false,
      error: { _form: ['Failed to create case study. Please try again.'] },
    };
  }

  // Check case study record limit for initial items
  if (initialItems.length > 0) {
    const recordLimitCheck = await checkCaseStudyRecordLimit(authUser.id, caseStudy.id);
    if (initialItems.length > recordLimitCheck.max) {
      return {
        success: false,
        error: { _form: [`Too many items (${initialItems.length}). Maximum per case study is ${recordLimitCheck.max}. Upgrade your plan for more.`] },
      };
    }
  }

  // Add initial items if provided
  if (initialItems.length > 0) {
    // Get all profile IDs owned by this user to validate item ownership
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: userProfiles } = await (supabase as any)
      .from('profiles')
      .select('id')
      .eq('user_id', internalUserId);
    const userProfileIds = new Set((userProfiles ?? []).map((p: { id: string }) => p.id));

    // Validate ownership of referenced documents/imaging
    const validItems: typeof initialItems = [];
    for (const item of initialItems) {
      if (item.documentId) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: doc } = await (supabase as any)
          .from('documents')
          .select('profile_id')
          .eq('id', item.documentId)
          .single();
        if (!doc || !userProfileIds.has(doc.profile_id)) continue;
      }
      if (item.imagingStudyId) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: img } = await (supabase as any)
          .from('imaging_studies')
          .select('profile_id')
          .eq('id', item.imagingStudyId)
          .single();
        if (!img || !userProfileIds.has(img.profile_id)) continue;
      }
      validItems.push(item);
    }

    if (validItems.length > 0) {
      const itemsToInsert = validItems.map((item, index) => ({
        case_study_id: caseStudy.id,
        document_id: item.documentId || null,
        imaging_study_id: item.imagingStudyId || null,
        display_order: index + 1,
      }));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: itemsError } = await (supabase as any)
        .from('case_study_items')
        .insert(itemsToInsert);

      if (itemsError) {
        console.error('Error adding initial items:', itemsError);
      }
    }
  }

  revalidatePath('/dashboard/case-studies');
  return { success: true, data: { caseStudyId: caseStudy.id } };
}

/**
 * Create a case study from the wizard flow.
 * Standalone async function (not a form action).
 */
export async function createCaseStudyFromWizard(params: {
  profileId: string;
  title: string;
  notes: string;
  imagingStudyIds: string[];
  documentIds: string[];
  medicationIds: string[];
  documentImagingLinks?: Record<string, string>;
  voiceNoteId?: string | null;
  profileVisibility?: Record<string, boolean>;
  idempotencyKey?: string;
}): Promise<CaseStudyActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to create a case study'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Validate wizard payload
  const parsed = caseStudyWizardSchema.safeParse({
    title: params.title,
    notes: params.notes,
    imagingStudyIds: params.imagingStudyIds,
    documentIds: params.documentIds,
    medicationIds: params.medicationIds,
    documentImagingLinks: params.documentImagingLinks,
    voiceNoteId: params.voiceNoteId,
    profileVisibility: params.profileVisibility,
  });

  if (!parsed.success) {
    const errors = parsed.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.title) fieldErrors.title = errors.fieldErrors.title;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Check limit
  const limitCheck = await checkCaseStudyLimit(authUser.id);
  if (!limitCheck.allowed) {
    return {
      success: false,
      error: {
        _form: [
          `You have reached your case study limit (${limitCheck.current}/${limitCheck.max}). Please upgrade your plan.`,
        ],
      },
    };
  }

  // Verify profile belongs to user
  const { data: profile, error: profileError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('profiles')
    .select('user_id')
    .eq('id', params.profileId)
    .single();

  if (profileError || !profile || profile.user_id !== internalUserId) {
    return {
      success: false,
      error: { _form: ['Profile not found or you do not have access'] },
    };
  }

  // Check profile restriction
  const wizardRestriction = await checkProfileRestriction(authUser.id, params.profileId);
  if (wizardRestriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  // Validate all referenced IDs belong to the given profile
  const { imagingStudyIds, documentIds, medicationIds, documentImagingLinks } = parsed.data;

  if (imagingStudyIds.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: imagingStudies } = await (supabase as any)
      .from('imaging_studies')
      .select('id')
      .eq('profile_id', params.profileId)
      .in('id', imagingStudyIds);
    if (!imagingStudies || imagingStudies.length !== imagingStudyIds.length) {
      return {
        success: false,
        error: { _form: ['One or more imaging studies not found or do not belong to this profile'] },
      };
    }
  }

  if (documentIds.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: documents } = await (supabase as any)
      .from('documents')
      .select('id')
      .eq('profile_id', params.profileId)
      .in('id', documentIds);
    if (!documents || documents.length !== documentIds.length) {
      return {
        success: false,
        error: { _form: ['One or more documents not found or do not belong to this profile'] },
      };
    }
  }

  if (medicationIds.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: medications } = await (supabase as any)
      .from('medications')
      .select('id')
      .eq('profile_id', params.profileId)
      .in('id', medicationIds);
    if (!medications || medications.length !== medicationIds.length) {
      return {
        success: false,
        error: { _form: ['One or more medications not found or do not belong to this profile'] },
      };
    }
  }

  // Check case study record limit for total items
  const totalItems = imagingStudyIds.length + documentIds.length + medicationIds.length;
  if (totalItems > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: sub } = await (supabase as any)
      .from('subscriptions')
      .select('max_case_study_records')
      .eq('user_id', internalUserId)
      .single();
    if (sub && totalItems > sub.max_case_study_records) {
      return {
        success: false,
        error: { _form: [`Too many items (${totalItems}). Maximum per case study is ${sub.max_case_study_records}. Upgrade your plan for more.`] },
      };
    }
  }

  // Insert case study — unique constraint on (profile_id, title) prevents duplicates
  const insertData: Record<string, unknown> = {
    profile_id: params.profileId,
    created_by_user_id: internalUserId,
    title: parsed.data.title,
    description: parsed.data.notes,
    voice_note_id: parsed.data.voiceNoteId || null,
    profile_visibility: parsed.data.profileVisibility || undefined,
  };
  if (params.idempotencyKey) {
    insertData.idempotency_key = params.idempotencyKey;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: caseStudy, error: createError } = await (supabase as any)
    .from('case_studies')
    .insert(insertData)
    .select('id')
    .single();

  if (createError) {
    // Unique constraint violation = duplicate (same profile + title, or same idempotency key)
    if (createError.code === '23505') {
      // Return the existing case study
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: existing } = await (supabase as any)
        .from('case_studies')
        .select('id')
        .eq('profile_id', params.profileId)
        .eq('title', parsed.data.title)
        .single();
      if (existing) {
        revalidatePath('/dashboard/case-studies');
        return { success: true, data: { caseStudyId: existing.id } };
      }
    }
    console.error('Error creating case study:', createError);
    return {
      success: false,
      error: { _form: [createError.code === '23505' ? 'A case study with this title already exists. Please use a different title.' : 'Failed to create case study. Please try again.'] },
    };
  }

  if (!caseStudy) {
    return {
      success: false,
      error: { _form: ['Failed to create case study. Please try again.'] },
    };
  }

  // Phase 1: Insert imaging items, get back their IDs
  let displayOrder = 1;
  const imagingStudyIdToCaseItemId: Record<string, string> = {};

  if (imagingStudyIds.length > 0) {
    const imagingItems = imagingStudyIds.map((id) => ({
      case_study_id: caseStudy.id,
      imaging_study_id: id,
      document_id: null,
      medication_id: null,
      display_order: displayOrder++,
    }));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: insertedImaging, error: imagingError } = await (supabase as any)
      .from('case_study_items')
      .insert(imagingItems)
      .select('id, imaging_study_id');

    if (imagingError) {
      console.error('Error adding imaging items:', imagingError);
    } else if (insertedImaging) {
      for (const item of insertedImaging) {
        if (item.imaging_study_id) {
          imagingStudyIdToCaseItemId[item.imaging_study_id] = item.id;
        }
      }
    }
  }

  // Phase 2: Insert document items with linked_imaging_item_id resolved
  if (documentIds.length > 0) {
    const documentItems = documentIds.map((id) => {
      const linkedImagingStudyId = documentImagingLinks[id];
      const linkedItemId = linkedImagingStudyId
        ? imagingStudyIdToCaseItemId[linkedImagingStudyId] ?? null
        : null;
      return {
        case_study_id: caseStudy.id,
        imaging_study_id: null,
        document_id: id,
        medication_id: null,
        display_order: displayOrder++,
        linked_imaging_item_id: linkedItemId,
      };
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: docError } = await (supabase as any)
      .from('case_study_items')
      .insert(documentItems);

    if (docError) {
      console.error('Error adding document items:', docError);
    }
  }

  // Phase 3: Insert medication items
  if (medicationIds.length > 0) {
    const medicationItems = medicationIds.map((id) => ({
      case_study_id: caseStudy.id,
      imaging_study_id: null,
      document_id: null,
      medication_id: id,
      display_order: displayOrder++,
    }));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: medError } = await (supabase as any)
      .from('case_study_items')
      .insert(medicationItems);

    if (medError) {
      console.error('Error adding medication items:', medError);
    }
  }

  revalidatePath('/dashboard/case-studies');
  return { success: true, data: { caseStudyId: caseStudy.id } };
}

/**
 * Update a case study from the wizard flow.
 * Standalone async function (not a form action).
 */
export async function updateCaseStudyFromWizard(
  caseStudyId: string,
  params: {
    profileId: string;
    title: string;
    notes: string;
    imagingStudyIds: string[];
    documentIds: string[];
    medicationIds: string[];
    documentImagingLinks?: Record<string, string>;
    voiceNoteId?: string | null;
    profileVisibility?: Record<string, boolean>;
  }
): Promise<CaseStudyActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to update a case study'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Validate wizard payload
  const parsed = caseStudyWizardSchema.safeParse({
    title: params.title,
    notes: params.notes,
    imagingStudyIds: params.imagingStudyIds,
    documentIds: params.documentIds,
    medicationIds: params.medicationIds,
    documentImagingLinks: params.documentImagingLinks,
    voiceNoteId: params.voiceNoteId,
    profileVisibility: params.profileVisibility,
  });

  if (!parsed.success) {
    const errors = parsed.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.title) fieldErrors.title = errors.fieldErrors.title;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Verify case study belongs to user
  const { data: caseStudy, error: csError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .select('id')
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId)
    .single();

  if (csError || !caseStudy) {
    return {
      success: false,
      error: { _form: ['Case study not found or you do not have access'] },
    };
  }

  // Verify profile belongs to user
  const { data: profile, error: profileError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('profiles')
    .select('user_id')
    .eq('id', params.profileId)
    .single();

  if (profileError || !profile || profile.user_id !== internalUserId) {
    return {
      success: false,
      error: { _form: ['Profile not found or you do not have access'] },
    };
  }

  // Check profile restriction
  const updateRestriction = await checkProfileRestriction(authUser.id, params.profileId);
  if (updateRestriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  // Validate all referenced IDs belong to the given profile
  const { imagingStudyIds, documentIds, medicationIds, documentImagingLinks } = parsed.data;

  if (imagingStudyIds.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: imagingStudies } = await (supabase as any)
      .from('imaging_studies')
      .select('id')
      .eq('profile_id', params.profileId)
      .in('id', imagingStudyIds);
    if (!imagingStudies || imagingStudies.length !== imagingStudyIds.length) {
      return {
        success: false,
        error: { _form: ['One or more imaging studies not found or do not belong to this profile'] },
      };
    }
  }

  if (documentIds.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: documents } = await (supabase as any)
      .from('documents')
      .select('id')
      .eq('profile_id', params.profileId)
      .in('id', documentIds);
    if (!documents || documents.length !== documentIds.length) {
      return {
        success: false,
        error: { _form: ['One or more documents not found or do not belong to this profile'] },
      };
    }
  }

  if (medicationIds.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: medications } = await (supabase as any)
      .from('medications')
      .select('id')
      .eq('profile_id', params.profileId)
      .in('id', medicationIds);
    if (!medications || medications.length !== medicationIds.length) {
      return {
        success: false,
        error: { _form: ['One or more medications not found or do not belong to this profile'] },
      };
    }
  }

  // Update case study row
  const { error: updateError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .update({
      title: parsed.data.title,
      description: parsed.data.notes,
      voice_note_id: parsed.data.voiceNoteId || null,
      profile_visibility: parsed.data.profileVisibility || undefined,
    })
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId);

  if (updateError) {
    console.error('Error updating case study:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update case study. Please try again.'] },
    };
  }

  // Check case study record limit for total items
  const totalItems = imagingStudyIds.length + documentIds.length + medicationIds.length;
  if (totalItems > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: sub } = await (supabase as any)
      .from('subscriptions')
      .select('max_case_study_records')
      .eq('user_id', internalUserId)
      .single();
    if (sub && totalItems > sub.max_case_study_records) {
      return {
        success: false,
        error: { _form: [`Too many items (${totalItems}). Maximum per case study is ${sub.max_case_study_records}. Upgrade your plan for more.`] },
      };
    }
  }

  // Delete all existing items for this case study
  const { error: deleteItemsError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_study_items')
    .delete()
    .eq('case_study_id', caseStudyId);

  if (deleteItemsError) {
    console.error('Error deleting existing items:', deleteItemsError);
    return {
      success: false,
      error: { _form: ['Failed to update case study items. Please try again.'] },
    };
  }

  // Phase 1: Insert imaging items, get back their IDs
  let displayOrder = 1;
  const imagingStudyIdToCaseItemId: Record<string, string> = {};

  if (imagingStudyIds.length > 0) {
    const imagingItems = imagingStudyIds.map((id) => ({
      case_study_id: caseStudyId,
      imaging_study_id: id,
      document_id: null,
      medication_id: null,
      display_order: displayOrder++,
    }));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: insertedImaging, error: imagingError } = await (supabase as any)
      .from('case_study_items')
      .insert(imagingItems)
      .select('id, imaging_study_id');

    if (imagingError) {
      console.error('Error adding imaging items:', imagingError);
    } else if (insertedImaging) {
      for (const item of insertedImaging) {
        if (item.imaging_study_id) {
          imagingStudyIdToCaseItemId[item.imaging_study_id] = item.id;
        }
      }
    }
  }

  // Phase 2: Insert document items with linked_imaging_item_id resolved
  if (documentIds.length > 0) {
    const documentItems = documentIds.map((id) => {
      const linkedImagingStudyId = documentImagingLinks[id];
      const linkedItemId = linkedImagingStudyId
        ? imagingStudyIdToCaseItemId[linkedImagingStudyId] ?? null
        : null;
      return {
        case_study_id: caseStudyId,
        imaging_study_id: null,
        document_id: id,
        medication_id: null,
        display_order: displayOrder++,
        linked_imaging_item_id: linkedItemId,
      };
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: docError } = await (supabase as any)
      .from('case_study_items')
      .insert(documentItems);

    if (docError) {
      console.error('Error adding document items:', docError);
    }
  }

  // Phase 3: Insert medication items
  if (medicationIds.length > 0) {
    const medicationItems = medicationIds.map((id) => ({
      case_study_id: caseStudyId,
      imaging_study_id: null,
      document_id: null,
      medication_id: id,
      display_order: displayOrder++,
    }));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: medError } = await (supabase as any)
      .from('case_study_items')
      .insert(medicationItems);

    if (medError) {
      console.error('Error adding medication items:', medError);
    }
  }

  revalidatePath('/dashboard/case-studies');
  revalidatePath(`/dashboard/case-studies/${caseStudyId}`);
  return { success: true, data: { caseStudyId } };
}

/**
 * Update an existing case study.
 */
export async function updateCaseStudy(
  caseStudyId: string,
  _prevState: CaseStudyActionResult | null,
  formData: FormData
): Promise<CaseStudyActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to update a case study'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Parse form data
  const rawData: Record<string, unknown> = {};

  const title = formData.get('title');
  if (title) rawData.title = title;

  const description = formData.get('description');
  if (description !== null) rawData.description = description;

  // Validate
  const result = caseStudyUpdateSchema.safeParse(rawData);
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
  if (result.data.description !== undefined) updateData.description = result.data.description;

  // Update case study (only if user owns it)
  const { error: updateError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .update(updateData)
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId);

  if (updateError) {
    console.error('Error updating case study:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update case study. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/case-studies');
  revalidatePath(`/dashboard/case-studies/${caseStudyId}`);
  return { success: true, data: { caseStudyId } };
}

/**
 * Delete a case study.
 * This will also cascade delete all items and shares.
 */
export async function deleteCaseStudy(caseStudyId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to delete a case study'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Delete case study (only if user owns it)
  const { error: deleteError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .delete()
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId);

  if (deleteError) {
    console.error('Error deleting case study:', deleteError);
    return {
      success: false,
      error: { _form: ['Failed to delete case study. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/case-studies');
  return { success: true };
}

/**
 * Bulk delete multiple case studies.
 */
export async function bulkDeleteCaseStudies(
  caseStudyIds: string[]
): Promise<ActionResult<{ deleted: number }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to delete case studies'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  if (!caseStudyIds || caseStudyIds.length === 0) {
    return {
      success: false,
      error: { _form: ['No case studies selected'] },
    };
  }

  if (caseStudyIds.length > 100) {
    return {
      success: false,
      error: { _form: ['Cannot delete more than 100 case studies at once'] },
    };
  }

  // Validate all IDs are UUIDs
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!caseStudyIds.every(id => UUID_RE.test(id))) {
    return {
      success: false,
      error: { _form: ['Invalid case study ID format'] },
    };
  }

  // Delete case studies (only if user owns them)
  const { error: deleteError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .delete()
    .in('id', caseStudyIds)
    .eq('created_by_user_id', internalUserId);

  if (deleteError) {
    console.error('Error deleting case studies:', deleteError);
    return {
      success: false,
      error: { _form: ['Failed to delete case studies. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/case-studies');
  return { success: true, data: { deleted: caseStudyIds.length } };
}

/**
 * Add an item to a case study.
 */
export async function addItemToCaseStudy(
  caseStudyId: string,
  recordId: string,
  recordType: 'document' | 'imaging' | 'medication'
): Promise<ItemActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to add items'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Verify case study belongs to user
  const { data: caseStudy, error: csError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .select('id, profile_id')
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId)
    .single();

  if (csError || !caseStudy) {
    return {
      success: false,
      error: { _form: ['Case study not found or you do not have access'] },
    };
  }

  // Check profile restriction
  const addItemRestriction = await checkProfileRestriction(authUser.id, caseStudy.profile_id);
  if (addItemRestriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  // Verify the referenced record belongs to one of the user's profiles
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userProfiles } = await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('user_id', internalUserId);
  const userProfileIds = new Set((userProfiles ?? []).map((p: { id: string }) => p.id));

  const tableNameMap: Record<string, string> = {
    document: 'documents',
    imaging: 'imaging_studies',
    medication: 'medications',
  };
  const tableName = tableNameMap[recordType];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: record } = await (supabase as any)
    .from(tableName)
    .select('profile_id')
    .eq('id', recordId)
    .single();

  if (!record || !userProfileIds.has(record.profile_id)) {
    return {
      success: false,
      error: { _form: ['Record not found or you do not have access'] },
    };
  }

  // Check case study record limit
  const recordLimitCheck = await checkCaseStudyRecordLimit(authUser.id, caseStudyId);
  if (!recordLimitCheck.allowed) {
    return {
      success: false,
      error: { _form: [`Case study item limit reached (${recordLimitCheck.current}/${recordLimitCheck.max}). Upgrade your plan to add more items.`] },
    };
  }

  // Get current max display order
  const { data: existingItems } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_study_items')
    .select('display_order')
    .eq('case_study_id', caseStudyId)
    .order('display_order', { ascending: false })
    .limit(1);

  const maxOrder = existingItems?.[0]?.display_order ?? 0;

  // Validate and prepare item data
  const itemData = {
    caseStudyId,
    documentId: recordType === 'document' ? recordId : null,
    imagingStudyId: recordType === 'imaging' ? recordId : null,
    medicationId: recordType === 'medication' ? recordId : null,
    displayOrder: maxOrder + 1,
    contextNotes: '',
  };

  const result = caseStudyItemInsertSchema.safeParse(itemData);
  if (!result.success) {
    return {
      success: false,
      error: { _form: ['Invalid item data'] },
    };
  }

  // Add item
  const { data: item, error: insertError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_study_items')
    .insert({
      case_study_id: caseStudyId,
      document_id: result.data.documentId,
      imaging_study_id: result.data.imagingStudyId,
      medication_id: result.data.medicationId,
      display_order: result.data.displayOrder,
      context_notes: result.data.contextNotes,
    })
    .select('id')
    .single();

  if (insertError || !item) {
    console.error('Error adding item:', insertError);
    return {
      success: false,
      error: { _form: ['Failed to add item. Please try again.'] },
    };
  }

  revalidatePath(`/dashboard/case-studies/${caseStudyId}`);
  return { success: true, data: { itemId: item.id } };
}

/**
 * Remove an item from a case study.
 */
export async function removeItemFromCaseStudy(
  caseStudyId: string,
  itemId: string
): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to remove items'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Verify case study belongs to user
  const { data: caseStudy, error: csError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .select('id')
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId)
    .single();

  if (csError || !caseStudy) {
    return {
      success: false,
      error: { _form: ['Case study not found or you do not have access'] },
    };
  }

  // Remove item
  const { error: deleteError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_study_items')
    .delete()
    .eq('id', itemId)
    .eq('case_study_id', caseStudyId);

  if (deleteError) {
    console.error('Error removing item:', deleteError);
    return {
      success: false,
      error: { _form: ['Failed to remove item. Please try again.'] },
    };
  }

  revalidatePath(`/dashboard/case-studies/${caseStudyId}`);
  return { success: true };
}

/**
 * Reorder items in a case study.
 */
export async function reorderCaseStudyItems(
  caseStudyId: string,
  itemIds: string[]
): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to reorder items'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Validate input
  const result = caseStudyItemReorderSchema.safeParse({ caseStudyId, itemIds });
  if (!result.success) {
    return {
      success: false,
      error: { _form: ['Invalid reorder data'] },
    };
  }

  // Verify case study belongs to user
  const { data: caseStudy, error: csError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .select('id')
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId)
    .single();

  if (csError || !caseStudy) {
    return {
      success: false,
      error: { _form: ['Case study not found or you do not have access'] },
    };
  }

  // Update display orders
  const updates = itemIds.map((itemId, index) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from('case_study_items')
      .update({ display_order: index + 1 })
      .eq('id', itemId)
      .eq('case_study_id', caseStudyId)
  );

  const results = await Promise.all(updates);
  const hasError = results.some((r) => r.error);

  if (hasError) {
    console.error('Error reordering items:', results.find((r) => r.error)?.error);
    return {
      success: false,
      error: { _form: ['Failed to reorder items. Please try again.'] },
    };
  }

  revalidatePath(`/dashboard/case-studies/${caseStudyId}`);
  return { success: true };
}

/**
 * Duplicate a case study.
 */
export async function duplicateCaseStudy(
  caseStudyId: string
): Promise<CaseStudyActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user using safe auth helper
  const authUser = await getSafeAuthUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to duplicate a case study'] },
    };
  }

  // Get internal user ID from auth user ID
  const { data: internalUser, error: userError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', authUser.id)
    .single();

  if (userError || !internalUser) {
    console.error('Error fetching internal user:', userError);
    return {
      success: false,
      error: { _form: ['User not found. Please try logging in again.'] },
    };
  }

  const internalUserId = internalUser.id;

  // Check limit (passes authUser.id, function handles the lookup internally)
  const limitCheck = await checkCaseStudyLimit(authUser.id);
  if (!limitCheck.allowed) {
    return {
      success: false,
      error: {
        _form: [
          `You have reached your case study limit (${limitCheck.current}/${limitCheck.max}). Please upgrade your plan.`,
        ],
      },
    };
  }

  // Get original case study with items
  const { data: original, error: fetchError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .select(`
      *,
      items:case_study_items(*)
    `)
    .eq('id', caseStudyId)
    .eq('created_by_user_id', internalUserId)
    .single();

  if (fetchError || !original) {
    return {
      success: false,
      error: { _form: ['Case study not found or you do not have access'] },
    };
  }

  // Check profile restriction on the original's profile
  const dupRestriction = await checkProfileRestriction(authUser.id, original.profile_id);
  if (dupRestriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  // Create duplicate
  const { data: newCaseStudy, error: createError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
    .from('case_studies')
    .insert({
      profile_id: original.profile_id,
      created_by_user_id: internalUserId,
      title: `${original.title} (Copy)`,
      description: original.description,
    })
    .select('id')
    .single();

  if (createError || !newCaseStudy) {
    console.error('Error duplicating case study:', createError);
    return {
      success: false,
      error: { _form: ['Failed to duplicate case study. Please try again.'] },
    };
  }

  // Duplicate items
  if (original.items && original.items.length > 0) {
    const newItems = original.items.map(
      (item: {
        document_id: string | null;
        imaging_study_id: string | null;
        medication_id: string | null;
        display_order: number;
        context_notes: string;
        include_ai_summary: boolean;
        include_extracted_data: boolean;
      }) => ({
        case_study_id: newCaseStudy.id,
        document_id: item.document_id,
        imaging_study_id: item.imaging_study_id,
        medication_id: item.medication_id,
        display_order: item.display_order,
        context_notes: item.context_notes,
        include_ai_summary: item.include_ai_summary,
        include_extracted_data: item.include_extracted_data,
      })
    );

    const { error: itemsError } = // eslint-disable-next-line @typescript-eslint/no-explicit-any
await (supabase as any)
      .from('case_study_items')
      .insert(newItems);

    if (itemsError) {
      console.error('Error duplicating items:', itemsError);
      // Don't fail, case study was created
    }
  }

  revalidatePath('/dashboard/case-studies');
  return { success: true, data: { caseStudyId: newCaseStudy.id } };
}
