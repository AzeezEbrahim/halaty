'use server';

/**
 * Profile Actions
 *
 * Server actions for managing user profiles.
 */

import { createServerClient } from '@workspace/supabase/server';
import { requireVerifiedUser } from '@/lib/auth/require-verified-user';
import { getProfileAvatarPath } from '@workspace/supabase/storage';
import { profileInsertSchema, profileUpdateSchema } from '@workspace/types/schemas';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@workspace/types/schemas';
import {
  AVATAR_ALLOWED_MIME_TYPES,
  AVATAR_MAX_SIZE_BYTES,
} from '@/lib/storage/constraints';
import { updateStorageUsageForCurrentUser } from '@/lib/storage/usage';
import { checkProfileLimit } from '@/lib/queries/user';

type ProfileActionResult = ActionResult<{ profileId: string }>;

/**
 * Create a new profile (family member).
 */
export async function createProfile(
  _prevState: ProfileActionResult | null,
  formData: FormData
): Promise<ProfileActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to create a profile'] },
    };
  }

  // Resolve internal user id via DB helper
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userId, error: userError } = await (supabase.rpc as any)(
    'get_current_user_id'
  );

  if (userError || !userId) {
    return {
      success: false,
      error: { _form: ['User not found'] },
    };
  }

  // Check profile limit. Must use the helper (admin client) — calling
  // the RPC directly via the user-scoped client silently fails because
  // public.check_profile_limit is granted to service_role only (see
  // supabase/schemas/supabase/90_ai_grants.sql:102-104), so the response
  // is `null` and `!null` would falsely report "limit reached" for every
  // user even when they're well under their cap.
  const canAddProfile = await checkProfileLimit(userId);
  if (!canAddProfile) {
    return {
      success: false,
      error: { _form: ['You have reached your profile limit. Please upgrade to add more profiles.'] },
    };
  }

  // Parse form data
  const rawData = {
    userId: userId,
    profileType: formData.get('profileType') ?? 'family_member',
    relationship: formData.get('relationship') ?? 'other',
    firstName: formData.get('firstName'),
    lastName: formData.get('lastName') ?? '',
    dateOfBirth: formData.get('dateOfBirth') || null,
    gender: formData.get('gender') || null,
    avatarUrl: formData.get('avatarUrl') || null,
    avatarColor: formData.get('avatarColor') || null,
    // Health info (now available on create too)
    heightCm: formData.get('heightCm') ? Number(formData.get('heightCm')) : null,
    weightKg: formData.get('weightKg') ? Number(formData.get('weightKg')) : null,
    bloodType: formData.get('bloodType') || null,
    allergies: formData.get('allergies')
      ? String(formData.get('allergies')).split(',').map((s) => s.trim()).filter(Boolean)
      : [],
    chronicConditions: formData.get('chronicConditions')
      ? String(formData.get('chronicConditions')).split(',').map((s) => s.trim()).filter(Boolean)
      : [],
    importantNotes: formData.get('importantNotes') || '',
    isSmoker: formData.get('isSmoker') === 'on',
    isNicotineUser: formData.get('isNicotineUser') === 'on',
    familyChronicDiseases: formData.get('familyChronicDiseases')
      ? String(formData.get('familyChronicDiseases')).split(',').map((s) => s.trim()).filter(Boolean)
      : [],
  };

  // Validate
  const result = profileInsertSchema.safeParse(rawData);
  if (!result.success) {
    const errors = result.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.firstName) fieldErrors.firstName = errors.fieldErrors.firstName;
    if (errors.fieldErrors.lastName) fieldErrors.lastName = errors.fieldErrors.lastName;
    if (errors.fieldErrors.dateOfBirth) fieldErrors.dateOfBirth = errors.fieldErrors.dateOfBirth;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Get next display order
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existingProfiles } = await (supabase as any)
    .from('profiles')
    .select('display_order')
    .eq('user_id', userId)
    .order('display_order', { ascending: false })
    .limit(1);

  const nextOrder = (existingProfiles?.[0]?.display_order ?? 0) + 1;

  // Create profile
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: createError } = await (supabase as any)
    .from('profiles')
    .insert({
      user_id: result.data.userId,
      profile_type: result.data.profileType,
      relationship: result.data.relationship,
      first_name: result.data.firstName,
      last_name: result.data.lastName ?? '',
      date_of_birth: result.data.dateOfBirth ?? null,
      gender: result.data.gender,
      avatar_url: result.data.avatarUrl ?? null,
      avatar_color: result.data.avatarColor ?? null,
      height_cm: result.data.heightCm ?? null,
      weight_kg: result.data.weightKg ?? null,
      blood_type: result.data.bloodType ?? null,
      allergies: result.data.allergies ?? [],
      chronic_conditions: result.data.chronicConditions ?? [],
      important_notes: result.data.importantNotes ?? '',
      is_smoker: result.data.isSmoker ?? false,
      is_nicotine_user: result.data.isNicotineUser ?? false,
      family_chronic_diseases: result.data.familyChronicDiseases ?? [],
      display_order: nextOrder,
    })
    .select('id')
    .single();

  if (createError) {
    if (createError.code === '23505') {
      // Unique constraint violation — return the existing profile
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: existing } = await (supabase as any)
        .from('profiles')
        .select('id')
        .eq('user_id', userId)
        .eq('first_name', result.data.firstName)
        .eq('last_name', result.data.lastName ?? '')
        .single();
      if (existing) {
        revalidatePath('/dashboard');
        return { success: true, data: { profileId: existing.id } };
      }
    }
    console.error('Error creating profile:', createError);
    return {
      success: false,
      error: { _form: [createError.code === '23505' ? 'A profile with this name already exists.' : 'Failed to create profile. Please try again.'] },
    };
  }

  if (!profile) {
    return { success: false, error: { _form: ['Failed to create profile.'] } };
  }

  revalidatePath('/dashboard');
  return { success: true, data: { profileId: profile.id } };
}

/**
 * Update an existing profile.
 */
export async function updateProfile(
  profileId: string,
  _prevState: ProfileActionResult | null,
  formData: FormData
): Promise<ProfileActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to update a profile'] },
    };
  }

  // Verify profile belongs to current user (defense-in-depth, RLS also enforces this)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profileCheck, error: profileCheckError } = await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('id', profileId)
    .single();

  if (profileCheckError || !profileCheck) {
    return {
      success: false,
      error: { _form: ['Profile not found or access denied'] },
    };
  }

  // Parse form data
  const rawData: Record<string, unknown> = {};

  const firstName = formData.get('firstName');
  if (firstName) rawData.firstName = firstName;

  const lastName = formData.get('lastName');
  if (lastName !== null) rawData.lastName = lastName;

  const dateOfBirth = formData.get('dateOfBirth');
  if (dateOfBirth !== null) rawData.dateOfBirth = dateOfBirth || null;

  const gender = formData.get('gender');
  if (gender) rawData.gender = gender;

  const relationship = formData.get('relationship');
  if (relationship) rawData.relationship = relationship;

  const avatarColor = formData.get('avatarColor');
  if (avatarColor !== null) rawData.avatarColor = avatarColor || null;

  const avatarUrl = formData.get('avatarUrl');
  if (avatarUrl !== null) rawData.avatarUrl = avatarUrl || null;

  const heightCm = formData.get('heightCm');
  if (heightCm !== null) rawData.heightCm = heightCm ? Number(heightCm) : null;

  const weightKg = formData.get('weightKg');
  if (weightKg !== null) rawData.weightKg = weightKg ? Number(weightKg) : null;

  const bloodType = formData.get('bloodType');
  if (bloodType !== null) rawData.bloodType = bloodType || null;

  const importantNotes = formData.get('importantNotes');
  if (importantNotes !== null) rawData.importantNotes = importantNotes;

  // Handle arrays (allergies, chronicConditions)
  const allergiesRaw = formData.get('allergies');
  if (allergiesRaw !== null) {
    rawData.allergies = typeof allergiesRaw === 'string' && allergiesRaw
      ? allergiesRaw.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
  }

  const chronicConditionsRaw = formData.get('chronicConditions');
  if (chronicConditionsRaw !== null) {
    rawData.chronicConditions = typeof chronicConditionsRaw === 'string' && chronicConditionsRaw
      ? chronicConditionsRaw.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
  }

  const isSmokerRaw = formData.get('isSmoker');
  if (isSmokerRaw !== null) {
    rawData.isSmoker = isSmokerRaw === 'on';
  }

  const isNicotineUserRaw = formData.get('isNicotineUser');
  if (isNicotineUserRaw !== null) {
    rawData.isNicotineUser = isNicotineUserRaw === 'on';
  }

  const familyChronicDiseasesRaw = formData.get('familyChronicDiseases');
  if (familyChronicDiseasesRaw !== null) {
    rawData.familyChronicDiseases = typeof familyChronicDiseasesRaw === 'string' && familyChronicDiseasesRaw
      ? familyChronicDiseasesRaw.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
  }

  // Validate
  const result = profileUpdateSchema.safeParse(rawData);
  if (!result.success) {
    const errors = result.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.firstName) fieldErrors.firstName = errors.fieldErrors.firstName;
    if (errors.fieldErrors.lastName) fieldErrors.lastName = errors.fieldErrors.lastName;
    if (errors.fieldErrors.dateOfBirth) fieldErrors.dateOfBirth = errors.fieldErrors.dateOfBirth;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Build update object with snake_case keys
  const updateData: Record<string, unknown> = {};
  if (result.data.firstName !== undefined) updateData.first_name = result.data.firstName;
  if (result.data.lastName !== undefined) updateData.last_name = result.data.lastName;
  if (result.data.relationship !== undefined) updateData.relationship = result.data.relationship;
  if (result.data.dateOfBirth !== undefined) updateData.date_of_birth = result.data.dateOfBirth;
  if (result.data.gender !== undefined) updateData.gender = result.data.gender;
  if (result.data.avatarColor !== undefined) updateData.avatar_color = result.data.avatarColor;
  if (result.data.avatarUrl !== undefined) updateData.avatar_url = result.data.avatarUrl;
  if (result.data.heightCm !== undefined) updateData.height_cm = result.data.heightCm;
  if (result.data.weightKg !== undefined) updateData.weight_kg = result.data.weightKg;
  if (result.data.bloodType !== undefined) updateData.blood_type = result.data.bloodType;
  if (result.data.allergies !== undefined) updateData.allergies = result.data.allergies;
  if (result.data.chronicConditions !== undefined) updateData.chronic_conditions = result.data.chronicConditions;
  if (result.data.importantNotes !== undefined) updateData.important_notes = result.data.importantNotes;
  if (result.data.isSmoker !== undefined) updateData.is_smoker = result.data.isSmoker;
  if (result.data.isNicotineUser !== undefined) updateData.is_nicotine_user = result.data.isNicotineUser;
  if (result.data.familyChronicDiseases !== undefined) updateData.family_chronic_diseases = result.data.familyChronicDiseases;

  // Update profile
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('profiles')
    .update(updateData)
    .eq('id', profileId);

  if (updateError) {
    console.error('Error updating profile:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update profile. Please try again.'] },
    };
  }

  // Auto-embed updated health data in background (fire-and-forget)
  import('@/lib/ai/client').then(({ embedStandaloneData }) => {
    embedStandaloneData(profileId).catch((err) => {
      console.error('Auto-embed profile failed:', err);
    });
  });

  revalidatePath('/dashboard');
  return { success: true, data: { profileId } };
}

/**
 * Delete a profile.
 * Cannot delete the owner profile.
 */
export async function deleteProfile(profileId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to delete a profile'] },
    };
  }

  // Verify profile exists and belongs to current user (RLS enforces this, defense-in-depth)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: fetchError } = await (supabase as any)
    .from('profiles')
    .select('profile_type')
    .eq('id', profileId)
    .single();

  if (fetchError || !profile) {
    return {
      success: false,
      error: { _form: ['Profile not found or access denied'] },
    };
  }

  if (profile.profile_type === 'owner') {
    return {
      success: false,
      error: { _form: ['Cannot delete the owner profile'] },
    };
  }

  // Delete the profile
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: deleteError } = await (supabase as any)
    .from('profiles')
    .delete()
    .eq('id', profileId);

  if (deleteError) {
    console.error('Error deleting profile:', deleteError);
    return {
      success: false,
      error: { _form: ['Failed to delete profile. Please try again.'] },
    };
  }

  revalidatePath('/dashboard');
  return { success: true };
}

/**
 * Switch the active profile for the current user.
 */
export async function switchProfile(profileId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to switch profiles'] },
    };
  }

  // Resolve internal user id via DB helper
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userId, error: userError } = await (supabase.rpc as any)(
    'get_current_user_id'
  );

  if (userError || !userId) {
    return {
      success: false,
      error: { _form: ['User not found'] },
    };
  }

  // Verify profile belongs to user
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: profileError } = await (supabase as any)
    .from('profiles')
    .select('user_id')
    .eq('id', profileId)
    .single();

  if (profileError || !profile) {
    return {
      success: false,
      error: { _form: ['Profile not found'] },
    };
  }

  // Verify the profile belongs to the current user
  if (profile.user_id !== userId) {
    return {
      success: false,
      error: { _form: ['You do not have permission to switch to this profile'] },
    };
  }

  // Update user's active profile
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('users')
    .update({ active_profile_id: profileId })
    .eq('id', userId);

  if (updateError) {
    console.error('Error switching profile:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to switch profile. Please try again.'] },
    };
  }

  revalidatePath('/dashboard', 'layout');
  return { success: true };
}

/**
 * Upload avatar for a profile.
 * Uploads to Supabase storage and updates the profile avatar_url.
 */
export async function uploadAvatar(
  profileId: string,
  formData: FormData
): Promise<ActionResult<{ avatarUrl: string }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to upload an avatar'] },
    };
  }

  // Verify profile belongs to current user (RLS enforces this, defense-in-depth)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profileOwnerCheck, error: profileOwnerError } = await (supabase as any)
    .from('profiles')
    .select('id')
    .eq('id', profileId)
    .single();

  if (profileOwnerError || !profileOwnerCheck) {
    return {
      success: false,
      error: { _form: ['Profile not found or access denied'] },
    };
  }

  const file = formData.get('avatar') as File | null;
  if (!file || file.size === 0) {
    return {
      success: false,
      error: { _form: ['No file provided'] },
    };
  }

  // Validate file type
  if (!(AVATAR_ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
    return {
      success: false,
      error: { _form: ['Invalid file type. Please upload a supported image format.'] },
    };
  }

  // Validate file size
  if (file.size > AVATAR_MAX_SIZE_BYTES) {
    return {
      success: false,
      error: { _form: ['File too large. Please upload a smaller image.'] },
    };
  }

  // Upload to storage
  const fileExt = file.name.split('.').pop() ?? 'jpg';
  const fileName = getProfileAvatarPath(authUser.id, profileId, fileExt);

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(fileName, file, {
      upsert: true,
      contentType: file.type,
    });

  if (uploadError) {
    console.error('Error uploading avatar:', uploadError);
    return {
      success: false,
      error: { _form: ['Failed to upload avatar. Please try again.'] },
    };
  }

  // Store the RELATIVE storage path (bucket is private). It is rendered via
  // the /api/avatar proxy (authenticated UI) or signed server-side (public
  // shares). A cache-busting query keeps the <img> fresh after re-upload;
  // getAvatarUrl()/avatarStoragePath() strip it before signing.
  const avatarUrl = `${fileName}?t=${Date.now()}`;

  // Update profile
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('profiles')
    .update({ avatar_url: avatarUrl })
    .eq('id', profileId);

  if (updateError) {
    console.error('Error updating profile avatar:', updateError);
    return {
      success: false,
      error: { _form: ['Avatar uploaded but failed to update profile. Please try again.'] },
    };
  }

  await updateStorageUsageForCurrentUser(supabase);
  revalidatePath('/dashboard');
  return { success: true, data: { avatarUrl } };
}

/**
 * Remove avatar for a profile.
 * Deletes from Supabase storage and sets avatar_url to null.
 */
export async function removeAvatar(profileId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to remove an avatar'] },
    };
  }

  // Get current avatar URL to find storage path
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: fetchError } = await (supabase as any)
    .from('profiles')
    .select('avatar_url')
    .eq('id', profileId)
    .single();

  if (fetchError || !profile) {
    return {
      success: false,
      error: { _form: ['Profile not found or access denied'] },
    };
  }

  // Delete from storage if there's an existing avatar
  if (profile.avatar_url) {
    // Extract path from URL - format is {userId}/{profileId}/avatar.{ext}
    const storagePath = `${authUser.id}/${profileId}`;

    // List all files in the profile folder and delete them
    const { data: files } = await supabase.storage
      .from('avatars')
      .list(storagePath);

    if (files && files.length > 0) {
      const filePaths = files.map((f) => `${storagePath}/${f.name}`);
      await supabase.storage.from('avatars').remove(filePaths);
    }
  }

  // Update profile to remove avatar_url
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('profiles')
    .update({ avatar_url: null })
    .eq('id', profileId);

  if (updateError) {
    console.error('Error removing avatar:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to remove avatar. Please try again.'] },
    };
  }

  await updateStorageUsageForCurrentUser(supabase);
  revalidatePath('/dashboard');
  return { success: true };
}
