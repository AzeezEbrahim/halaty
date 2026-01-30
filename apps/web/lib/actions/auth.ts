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

  redirect('/login?message=check-email');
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
