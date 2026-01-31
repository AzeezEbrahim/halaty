'use server';

/**
 * Auth Server Actions
 *
 * Handles user authentication: sign up, sign in, sign out, password reset.
 * Uses Supabase Auth with email/password.
 */

import { createServerClient } from '@workspace/supabase/server';
import {
  signUpSchema,
  signInSchema,
  resetPasswordSchema,
  updatePasswordSchema,
  verifyOtpSchema,
  resendOtpSchema,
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
 * 3. On success, redirect to /login?message=check-email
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
 * 2. Redirect to /login
 */
export async function signOut(): Promise<never> {
  const supabase = await createServerClient();

  await supabase.auth.signOut();

  revalidatePath('/', 'layout');
  redirect('/login');
}

/**
 * Request a password reset email.
 *
 * Flow:
 * 1. Validate email with resetPasswordSchema
 * 2. Call Supabase auth.resetPasswordForEmail()
 * 3. Return success (always, to prevent email enumeration)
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

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
  });

  if (error) {
    // Log error but don't expose to user (prevents email enumeration)
    console.error('Password reset error:', error);
  }

  // Always return success to prevent email enumeration
  return { success: true };
}

/**
 * Update password after receiving reset email.
 *
 * Flow:
 * 1. Validate new password with updatePasswordSchema
 * 2. Call Supabase auth.updateUser()
 * 3. On success, redirect to /login?message=password-updated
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

  redirect('/login?message=password-updated');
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
