'use server';

/**
 * Auth Server Actions
 *
 * Handles user authentication: sign up, sign in, sign out, password reset.
 * Uses Supabase Auth with email/password.
 */

import { createServerClient, createAdminClient } from '@workspace/supabase/server';
import {
  signUpSchema,
  signInSchema,
  resetPasswordSchema,
  updatePasswordSchema,
  verifyOtpSchema,
  resendOtpSchema,
  changePasswordSchema,
  updatePhoneSchema,
  updateEmailSchema,
  type ActionResult,
} from '@workspace/types/schemas';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

/**
 * Sign up a new user with email and password.
 *
 * Flow:
 * 1. Validate input with signUpSchema
 * 2. Call Supabase auth.signUp()
 * 3. On success, redirect to /signup?message=check-email
 * 4. On error, return field-level errors
 *
 * Note: Supabase auth trigger creates user/profile/subscription automatically.
 */
export async function signUp(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawData = {
    email: formData.get('email'),
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  };

  const parsed = signUpSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createServerClient();

  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`,
    },
  });

  if (error) {
    return {
      success: false,
      error: { _form: [error.message] },
    };
  }

  // Redirect to OTP verification page
  redirect(`/otp?email=${encodeURIComponent(parsed.data.email)}`);
}

/**
 * Sign in an existing user with email and password.
 *
 * Flow:
 * 1. Validate input with signInSchema
 * 2. Call Supabase auth.signInWithPassword()
 * 3. On success, redirect to /dashboard
 * 4. On error, return { _form: [error.message] }
 */
export async function signIn(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawData = {
    email: formData.get('email'),
    password: formData.get('password'),
  };

  const parsed = signInSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createServerClient();

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return {
      success: false,
      error: { _form: [error.message] },
    };
  }

  revalidatePath('/', 'layout');
  redirect('/dashboard');
}

/**
 * Sign out the current user.
 *
 * Flow:
 * 1. Call Supabase auth.signOut()
 * 2. Redirect to landing page
 */
export async function signOut(): Promise<never> {
  const supabase = await createServerClient();

  await supabase.auth.signOut();

  revalidatePath('/', 'layout');
  redirect('/');
}

/**
 * Request a password reset email.
 *
 * Flow:
 * 1. Validate email with resetPasswordSchema
 * 2. Check if user exists
 * 3. Call Supabase auth.resetPasswordForEmail()
 * 4. Return success or error
 */
export async function resetPassword(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawData = {
    email: formData.get('email'),
  };

  const parsed = resetPasswordSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createServerClient();
  const adminClient = await createAdminClient();

  // Check if user exists by looking up in public.users table (using admin to bypass RLS)
  const { data: existingUser } = await adminClient
    .from('users')
    .select('id')
    .eq('email', parsed.data.email)
    .single();

  if (!existingUser) {
    return {
      success: false,
      error: { _form: ['No account found with this email address'] },
    };
  }

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
  });

  if (error) {
    console.error('Password reset error:', error);
    return {
      success: false,
      error: { _form: ['Failed to send reset email. Please try again.'] },
    };
  }

  return { success: true };
}

/**
 * Update password after receiving reset email.
 *
 * Flow:
 * 1. Validate new password with updatePasswordSchema
 * 2. Call Supabase auth.updateUser()
 * 3. On success, return { success: true }
 * 4. On error, return field-level errors
 */
export async function updatePassword(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawData = {
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  };

  const parsed = updatePasswordSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createServerClient();

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      success: false,
      error: { _form: [error.message] },
    };
  }

  return { success: true };
}

/**
 * Verify OTP code sent to user's email.
 *
 * Flow:
 * 1. Validate input with verifyOtpSchema
 * 2. Call Supabase auth.verifyOtp()
 * 3. On success, redirect to /dashboard
 * 4. On error, return field-level errors
 */
export async function verifyOtp(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawData = {
    email: formData.get('email'),
    token: formData.get('token'),
  };

  const parsed = verifyOtpSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createServerClient();

  const { error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.token,
    type: 'signup',
  });

  if (error) {
    return {
      success: false,
      error: { _form: [error.message] },
    };
  }

  revalidatePath('/', 'layout');
  redirect('/dashboard');
}

/**
 * Resend OTP verification email.
 *
 * Flow:
 * 1. Validate email with resendOtpSchema
 * 2. Call Supabase auth.resend()
 * 3. Return success or error
 */
export async function resendOtp(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawData = {
    email: formData.get('email'),
  };

  const parsed = resendOtpSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createServerClient();

  const { error } = await supabase.auth.resend({
    email: parsed.data.email,
    type: 'signup',
  });

  if (error) {
    return {
      success: false,
      error: { _form: [error.message] },
    };
  }

  return { success: true };
}

/**
 * Change password from settings (requires current password).
 *
 * Flow:
 * 1. Validate input with changePasswordSchema
 * 2. Verify current password by attempting sign in
 * 3. Update password using Supabase auth.updateUser()
 * 4. On success, return success
 * 5. On error, return field-level errors
 */
export async function changePassword(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawData = {
    currentPassword: formData.get('currentPassword'),
    newPassword: formData.get('newPassword'),
    confirmPassword: formData.get('confirmPassword'),
  };

  const parsed = changePasswordSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return {
      success: false,
      error: { _form: ['You must be logged in to change your password'] },
    };
  }

  // Verify current password by attempting sign in
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword,
  });

  if (signInError) {
    return {
      success: false,
      error: { currentPassword: ['Current password is incorrect'] },
    };
  }

  // Update to new password
  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (updateError) {
    return {
      success: false,
      error: { _form: [updateError.message] },
    };
  }

  revalidatePath('/dashboard/settings/security');
  return { success: true };
}

/**
 * Update email address for the current user.
 *
 * Flow:
 * 1. Validate input with updateEmailSchema
 * 2. Verify password by attempting sign in
 * 3. Update email using Supabase auth.updateUser()
 * 4. Supabase sends confirmation email to new address
 * 5. On success, return success message
 * 6. On error, return field-level errors
 */
export async function updateEmail(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawData = {
    newEmail: formData.get('newEmail'),
    password: formData.get('password'),
  };

  const parsed = updateEmailSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return {
      success: false,
      error: { _form: ['You must be logged in to change your email'] },
    };
  }

  // Check if new email is same as current
  if (parsed.data.newEmail.toLowerCase() === user.email.toLowerCase()) {
    return {
      success: false,
      error: { newEmail: ['New email must be different from current email'] },
    };
  }

  // Verify password by attempting sign in
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.password,
  });

  if (signInError) {
    return {
      success: false,
      error: { password: ['Password is incorrect'] },
    };
  }

  // Update email - Supabase will send confirmation to new address
  const { error: updateError } = await supabase.auth.updateUser({
    email: parsed.data.newEmail,
  }, {
    emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`,
  });

  if (updateError) {
    return {
      success: false,
      error: { _form: [updateError.message] },
    };
  }

  return { success: true };
}

/**
 * Update phone number for the current user.
 *
 * Flow:
 * 1. Validate input with updatePhoneSchema
 * 2. Update phone using Supabase auth.updateUser()
 * 3. On success, return success
 * 4. On error, return field-level errors
 */
export async function updatePhone(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawData = {
    countryCode: formData.get('countryCode'),
    phoneNumber: formData.get('phoneNumber'),
  };

  const parsed = updatePhoneSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      error: { _form: ['You must be logged in to update your phone number'] },
    };
  }

  // Combine country code and phone number
  const fullPhone = `${parsed.data.countryCode}${parsed.data.phoneNumber}`;

  // Update phone in Supabase Auth
  const { error: updateError } = await supabase.auth.updateUser({
    phone: fullPhone,
  });

  if (updateError) {
    return {
      success: false,
      error: { _form: [updateError.message] },
    };
  }

  revalidatePath('/dashboard/settings/security');
  return { success: true };
}

/**
 * Update phone number directly (full E.164 format).
 * Used with react-phone-number-input library.
 */
export async function updatePhoneDirect(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const { isValidPhoneNumber } = await import('libphonenumber-js');

  const phone = formData.get('phone');

  if (!phone || typeof phone !== 'string') {
    return {
      success: false,
      error: { phone: ['Please enter a phone number'] },
    };
  }

  // Use library validation for proper phone number checking
  if (!isValidPhoneNumber(phone)) {
    return {
      success: false,
      error: { phone: ['Please enter a valid phone number'] },
    };
  }

  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      error: { _form: ['You must be logged in to update your phone number'] },
    };
  }

  // Update phone in public.users table (more reliable for local dev)
  console.log("[updatePhoneDirect] Updating phone to:", phone);
  const adminClient = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (adminClient as any)
    .from('users')
    .update({ phone })
    .eq('external_auth_id', user.id);

  if (updateError) {
    console.error("[updatePhoneDirect] Error:", updateError);
    return {
      success: false,
      error: { _form: [updateError.message] },
    };
  }

  // Also try to update auth (may not work in local dev)
  await supabase.auth.updateUser({ phone });

  console.log("[updatePhoneDirect] Success, phone saved:", phone);
  revalidatePath('/dashboard/settings/security');
  return { success: true };
}

/**
 * Check if an email address already has an account.
 * Returns { exists: true } if account exists, { exists: false } if not.
 */
export async function checkEmailExists(email: string): Promise<{ exists: boolean }> {
  const adminClient = await createAdminClient();

  const { data: existingUser } = await adminClient
    .from('users')
    .select('id')
    .eq('email', email.toLowerCase().trim())
    .single();

  return { exists: !!existingUser };
}

/**
 * Sign up a new user with email, password, first name, and last name.
 * This version is used by the new auth flow that collects name during signup.
 */
export async function signUpWithName(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const rawData = {
    email: formData.get('email'),
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword') || formData.get('password'), // Allow single password field
    firstName: formData.get('firstName'),
    lastName: formData.get('lastName'),
  };

  const parsed = signUpSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  // Validate first and last name
  const firstName = rawData.firstName?.toString().trim();
  const lastName = rawData.lastName?.toString().trim();

  if (!firstName || firstName.length < 1) {
    return {
      success: false,
      error: { firstName: ['First name is required'] },
    };
  }

  if (!lastName || lastName.length < 1) {
    return {
      success: false,
      error: { lastName: ['Last name is required'] },
    };
  }

  const supabase = await createServerClient();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`,
      data: {
        first_name: firstName,
        last_name: lastName,
        full_name: `${firstName} ${lastName}`,
      },
    },
  });

  if (error) {
    return {
      success: false,
      error: { _form: [error.message] },
    };
  }

  // Update the user's name in the users table if we have a user
  if (data.user) {
    const adminClient = await createAdminClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (adminClient as any)
      .from('users')
      .update({
        first_name: firstName,
        last_name: lastName,
      })
      .eq('external_auth_id', data.user.id);
  }

  // Return success - the form will show OTP step
  return { success: true };
}

/**
 * Remove phone number for the current user.
 */
export async function removePhone(): Promise<ActionResult> {
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      error: { _form: ['You must be logged in to remove your phone number'] },
    };
  }

  // Remove phone from public.users table
  const adminClient = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (adminClient as any)
    .from('users')
    .update({ phone: null })
    .eq('external_auth_id', user.id);

  if (updateError) {
    return {
      success: false,
      error: { _form: [updateError.message] },
    };
  }

  // Also try to clear from auth
  await supabase.auth.updateUser({ phone: '' });

  revalidatePath('/dashboard/settings/security');
  return { success: true };
}
