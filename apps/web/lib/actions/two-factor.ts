'use server';

/**
 * Two-Factor Authentication Server Actions
 *
 * Handles verifying, enabling, and disabling email-based 2FA.
 * Core helpers (generate2FACode, verify2FACode) live in lib/helpers/two-factor.ts
 * to avoid exposing them as server actions.
 */

import { createServerClient, createAdminClient } from '@workspace/supabase/server';
import type { ActionResult } from '@workspace/types/schemas';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { TWO_FACTOR_PENDING_COOKIE } from '@/lib/constants/auth';
import { generate2FACode, verify2FACode } from '@/lib/helpers/two-factor';
import { checkRateLimitAsync } from '@/lib/rate-limit';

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

  // Rate limit: 5 verification attempts per 10 minutes per user (Redis-atomic
  // so the brute-force cap holds across instances/restarts, not just in-memory).
  const { allowed } = await checkRateLimitAsync(`2fa-verify:${userData.id}`, { max: 5, windowSec: 600 });
  if (!allowed) {
    return {
      success: false,
      error: { _form: ['Too many attempts. Please request a new code and try again.'] },
    };
  }

  const result = await verify2FACode(userData.id, code);

  if (!result.success) {
    return {
      success: false,
      error: { _form: [result.error === 'codeExpired' ? 'Code has expired. Please request a new one.' : 'Invalid verification code'] },
    };
  }

  // Clear the server-side pending flag (source of truth) FIRST, then the
  // UX cookie. Order matters: if the cookie were cleared first and this
  // update failed, the user could reach the dashboard while still pending.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (admin as any)
    .from('users')
    .update({ two_factor_pending: false })
    .eq('id', userData.id);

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

  // Rate limit: 3 resend attempts per 5 minutes per user
  const { allowed } = await checkRateLimitAsync(`2fa-resend:${userData.id}`, { max: 3, windowSec: 300 });
  if (!allowed) {
    return {
      success: false,
      error: { _form: ['Too many requests. Please wait before requesting a new code.'] },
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

    // Rate limit: 5 verification attempts per 10 minutes per user
    const { allowed: verifyAllowed } = await checkRateLimitAsync(`2fa-enable-verify:${userData.id}`, { max: 5, windowSec: 600 });
    if (!verifyAllowed) {
      return {
        success: false,
        error: { _form: ['Too many attempts. Please request a new code and try again.'] },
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
