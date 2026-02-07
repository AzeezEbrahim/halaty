'use server';

/**
 * Two-Factor Authentication Server Actions
 *
 * Handles generating, verifying, enabling, and disabling email-based 2FA.
 * All code operations use the admin client to bypass RLS (service role only table).
 */

import { createServerClient, createAdminClient } from '@workspace/supabase/server';
import type { ActionResult } from '@workspace/types/schemas';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { sendEmail } from '@/lib/email/send';
import { render2FAEmail } from '@/lib/email/templates/two-factor';
import { TWO_FACTOR_PENDING_COOKIE } from '@/lib/constants/auth';

/**
 * Generate a random 6-digit code.
 */
function generateCode(): string {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  return String(array[0]! % 1000000).padStart(6, '0');
}

/**
 * Generate a 2FA code, store it in DB, and send via email.
 */
export async function generate2FACode(
  userId: string,
  email: string
): Promise<{ success: boolean; error?: string }> {
  const admin = await createAdminClient();

  // Invalidate any existing unused codes for this user
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (admin as any)
    .from('email_2fa_codes')
    .update({ used: true })
    .eq('user_id', userId)
    .eq('used', false);

  const code = generateCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: insertError } = await (admin as any)
    .from('email_2fa_codes')
    .insert({
      user_id: userId,
      code,
      expires_at: expiresAt.toISOString(),
    });

  if (insertError) {
    console.error('[generate2FACode] Insert error:', insertError);
    return { success: false, error: 'Failed to generate code' };
  }

  // Send email
  const result = await sendEmail({
    to: email,
    subject: 'Your Halaty Verification Code',
    html: render2FAEmail(code),
  });

  if (!result.success) {
    return { success: false, error: 'Failed to send verification email' };
  }

  return { success: true };
}

/**
 * Verify a 2FA code against the database.
 */
export async function verify2FACode(
  userId: string,
  code: string
): Promise<{ success: boolean; error?: string }> {
  const admin = await createAdminClient();

  // Find a matching, unused, non-expired code
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (admin as any)
    .from('email_2fa_codes')
    .select('id, expires_at')
    .eq('user_id', userId)
    .eq('code', code)
    .eq('used', false)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) {
    return { success: false, error: 'invalidCode' };
  }

  // Check expiration
  if (new Date(data.expires_at) < new Date()) {
    return { success: false, error: 'codeExpired' };
  }

  // Mark as used
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (admin as any)
    .from('email_2fa_codes')
    .update({ used: true })
    .eq('id', data.id);

  return { success: true };
}

/**
 * Server action: Verify 2FA code during sign-in flow.
 * Called from the /2fa page.
 */
export async function verify2FASignIn(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const code = formData.get('code')?.toString();

  if (!code || code.length !== 6) {
    return {
      success: false,
      error: { _form: ['Please enter a 6-digit code'] },
    };
  }

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      error: { _form: ['Session expired. Please sign in again.'] },
    };
  }

  // Get internal user ID
  const admin = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userData } = await (admin as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', user.id)
    .single();

  if (!userData) {
    return {
      success: false,
      error: { _form: ['User not found'] },
    };
  }

  const result = await verify2FACode(userData.id, code);

  if (!result.success) {
    return {
      success: false,
      error: { _form: [result.error === 'codeExpired' ? 'Code has expired. Please request a new one.' : 'Invalid verification code'] },
    };
  }

  // Clear 2FA pending cookie
  const cookieStore = await cookies();
  cookieStore.delete(TWO_FACTOR_PENDING_COOKIE);

  redirect('/dashboard');
}

/**
 * Server action: Resend 2FA code during sign-in flow.
 */
export async function resend2FACode(
  _prevState: ActionResult | null,
  _formData: FormData
): Promise<ActionResult> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return {
      success: false,
      error: { _form: ['Session expired. Please sign in again.'] },
    };
  }

  // Get internal user ID
  const admin = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userData } = await (admin as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', user.id)
    .single();

  if (!userData) {
    return {
      success: false,
      error: { _form: ['User not found'] },
    };
  }

  const result = await generate2FACode(userData.id, user.email);

  if (!result.success) {
    return {
      success: false,
      error: { _form: [result.error ?? 'Failed to send code'] },
    };
  }

  return { success: true };
}

/**
 * Server action: Enable 2FA from settings.
 *
 * Two-step flow:
 * 1. step=send: Generate and send a test code
 * 2. step=verify: Verify the code and enable 2FA
 */
export async function enable2FA(
  _prevState: ActionResult<{ step: string }> | null,
  formData: FormData
): Promise<ActionResult<{ step: string }>> {
  const step = formData.get('step')?.toString();

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return {
      success: false,
      error: { _form: ['You must be logged in'] },
    };
  }

  const admin = await createAdminClient();

  // Get internal user ID
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userData } = await (admin as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', user.id)
    .single();

  if (!userData) {
    return {
      success: false,
      error: { _form: ['User not found'] },
    };
  }

  if (step === 'send') {
    const result = await generate2FACode(userData.id, user.email);
    if (!result.success) {
      return {
        success: false,
        error: { _form: [result.error ?? 'Failed to send code'] },
      };
    }
    return { success: true, data: { step: 'verify' } };
  }

  if (step === 'verify') {
    const code = formData.get('code')?.toString();

    if (!code || code.length !== 6) {
      return {
        success: false,
        error: { _form: ['Please enter a 6-digit code'] },
      };
    }

    const result = await verify2FACode(userData.id, code);

    if (!result.success) {
      return {
        success: false,
        error: { _form: [result.error === 'codeExpired' ? 'Code has expired. Please try again.' : 'Invalid verification code'] },
      };
    }

    // Enable 2FA
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: updateError } = await (admin as any)
      .from('users')
      .update({ email_2fa_enabled: true })
      .eq('id', userData.id);

    if (updateError) {
      return {
        success: false,
        error: { _form: ['Failed to enable 2FA'] },
      };
    }

    revalidatePath('/dashboard/settings/security');
    return { success: true, data: { step: 'done' } };
  }

  return {
    success: false,
    error: { _form: ['Invalid step'] },
  };
}

/**
 * Server action: Disable 2FA from settings.
 * Requires password confirmation.
 */
export async function disable2FA(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const password = formData.get('password')?.toString();

  if (!password) {
    return {
      success: false,
      error: { password: ['Password is required'] },
    };
  }

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return {
      success: false,
      error: { _form: ['You must be logged in'] },
    };
  }

  // Verify password
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password,
  });

  if (signInError) {
    return {
      success: false,
      error: { password: ['Incorrect password'] },
    };
  }

  // Disable 2FA
  const admin = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (admin as any)
    .from('users')
    .update({ email_2fa_enabled: false })
    .eq('external_auth_id', user.id);

  if (updateError) {
    return {
      success: false,
      error: { _form: ['Failed to disable 2FA'] },
    };
  }

  revalidatePath('/dashboard/settings/security');
  return { success: true };
}
