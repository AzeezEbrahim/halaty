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
import { cookies, headers } from 'next/headers';
import { PENDING_VERIFICATION_COOKIE, TWO_FACTOR_PENDING_COOKIE, sign2FACookieValue } from '@/lib/constants/auth';
import { generate2FACode } from '@/lib/helpers/two-factor';
import { checkRateLimitAsync } from '@/lib/rate-limit';
import { isDemoMode } from '@/lib/constants/demo';
import { isRegistrationOpen } from '@/lib/constants/registration';
import { isLoginAllowed } from '@/lib/auth/login-allowlist';
import * as Sentry from '@sentry/nextjs';

/** User-facing message when new-account registration is paused. */
function registrationPausedError(locale: string): string {
  return locale === 'ar'
    ? 'التسجيل متوقف مؤقتًا. سنفتح التسجيل قريبًا — يمكنك ترك بريدك ليصلك إشعار.'
    : 'Registration is currently paused. Sign-ups will reopen soon — you can leave your email to be notified.';
}

/** User-facing message when this email is not allowed to sign in during a pause. */
function loginPausedError(locale: string): string {
  return locale === 'ar'
    ? 'نعتذر منك 🙏 حالتي متوقفة مؤقتًا أثناء إجراء بعض التحسينات، والوصول غير متاح حاليًا. سنُعلمك فور إعادة فتح الموقع. شكرًا لسعة صدرك.'
    : "We're sorry 🙏 Halaty is temporarily offline while we make some improvements, so access isn't available right now. We'll notify you the moment the site reopens. Thank you for your patience.";
}

/**
 * Centralized login allow-list gate for EVERY session-minting / OTP path.
 * During a registration pause (REGISTRATION_OPEN=false), only allow-listed
 * emails may proceed. Returns a `paused` ActionResult to short-circuit the
 * caller, or null to continue. Used by signIn, verifyOtp and resendOtp so no
 * path can mint a session or send a code for a non-allow-listed email — closes
 * the OTP-path allow-list bypass.
 */
async function loginAllowlistGate(email: string, locale: string): Promise<ActionResult | null> {
  if (!isRegistrationOpen() && !(await isLoginAllowed(email))) {
    return { success: false, error: { paused: ['1'], _form: [loginPausedError(locale)] } };
  }
  return null;
}

const OTP_PENDING_COOKIE_MAX_AGE_SECONDS = 60 * 60;

// Error message translations
const errorTranslations: Record<string, { en: string; ar: string }> = {
  'Password must be at least 8 characters': {
    en: 'Password must be at least 8 characters',
    ar: 'كلمة المرور يجب أن تكون ٨ أحرف على الأقل',
  },
  'Password must contain a letter, a number, and a special character': {
    en: 'Password must contain a letter, a number, and a special character',
    ar: 'كلمة المرور يجب أن تحتوي على حرف ورقم ورمز خاص',
  },
  'Passwords do not match': {
    en: 'Passwords do not match',
    ar: 'كلمات المرور غير متطابقة',
  },
  'Valid email required': {
    en: 'Valid email required',
    ar: 'البريد الإلكتروني غير صحيح',
  },
  'First name is required': {
    en: 'First name is required',
    ar: 'الاسم الأول مطلوب',
  },
  'Last name is required': {
    en: 'Last name is required',
    ar: 'اسم العائلة مطلوب',
  },
  'Phone number is required': {
    en: 'Phone number is required',
    ar: 'رقم الجوال مطلوب',
  },
  'Please enter a valid phone number': {
    en: 'Please enter a valid phone number',
    ar: 'الرجاء إدخال رقم جوال صحيح',
  },
  'Invalid login credentials': {
    en: 'Invalid login credentials',
    ar: 'بيانات تسجيل الدخول غير صحيحة',
  },
};

function translateError(message: string, locale: string): string {
  const translation = errorTranslations[message];
  if (translation) {
    return locale === 'ar' ? translation.ar : translation.en;
  }
  return message;
}

function translateErrors(errors: Record<string, string[]>, locale: string): Record<string, string[]> {
  const translated: Record<string, string[]> = {};
  for (const [field, messages] of Object.entries(errors)) {
    translated[field] = messages.map(msg => translateError(msg, locale));
  }
  return translated;
}

async function getLocale(): Promise<string> {
  const headersList = await headers();
  const acceptLanguage = headersList.get('accept-language') || '';
  // Check if Arabic is preferred
  if (acceptLanguage.includes('ar')) {
    return 'ar';
  }
  return 'en';
}

function isEmailNotConfirmedError(message: string): boolean {
  const normalized = message.toLowerCase();
  return normalized.includes('email not confirmed') || normalized.includes('email_not_confirmed');
}

function isUserAlreadyRegisteredError(message: string): boolean {
  return message.toLowerCase().includes('user already registered');
}

function isOtpResendCooldownError(message: string): boolean {
  const normalized = message.toLowerCase();
  return normalized.includes('too many requests')
    || normalized.includes('rate limit')
    || normalized.includes('security purposes')
    || normalized.includes('wait');
}

async function redirectToOtp(email: string, errorMessage?: string): Promise<never> {
  const cookieStore = await cookies();
  cookieStore.set(PENDING_VERIFICATION_COOKIE, email, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: OTP_PENDING_COOKIE_MAX_AGE_SECONDS,
    path: '/',
  });

  if (errorMessage) {
    redirect(`/otp?error=${encodeURIComponent(errorMessage)}`);
  }

  redirect('/otp');
}

/**
 * Sign up a new user with email and password.
 *
 * Flow:
 * 1. Validate input with signUpSchema
 * 2. Call Supabase auth.signUp() to send email OTP
 * 3. On success, redirect to /otp
 * 4. On error, return field-level errors
 *
 * Note: Supabase auth trigger creates user/profile/subscription automatically.
 */
export async function signUp(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const locale = await getLocale();

  if (!isRegistrationOpen()) {
    return { success: false, error: { _form: [registrationPausedError(locale)] } };
  }

  const rawData = {
    email: formData.get('email'),
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  };

  const parsed = signUpSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: translateErrors(parsed.error.flatten().fieldErrors as Record<string, string[]>, locale),
    };
  }

  // Block reserved admin emails from public signup
  const reservedEmails = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  if (reservedEmails.includes(parsed.data.email.toLowerCase())) {
    return {
      success: false,
      error: { _form: [locale === 'ar' ? 'هذا الإيميل محجوز' : 'This email is reserved.'] },
    };
  }

  // Rate limit: 5 sign-up attempts per email per 15 minutes
  const { allowed } = await checkRateLimitAsync(`signup:${parsed.data.email}`, { max: 5, windowSec: 900 });
  if (!allowed) {
    return {
      success: false,
      error: { _form: [locale === 'ar' ? 'محاولات كثيرة، جرب بعدين' : 'Too many sign-up attempts. Please try again later.'] },
    };
  }

  const supabase = await createServerClient();

  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    if (isUserAlreadyRegisteredError(error.message)) {
      const { error: resendError } = await supabase.auth.resend({
        email: parsed.data.email,
        type: 'signup',
      });

      if (!resendError) {
        return await redirectToOtp(parsed.data.email);
      }

      if (isOtpResendCooldownError(resendError.message)) {
        return await redirectToOtp(parsed.data.email, 'A code was recently sent. Check your inbox and enter that code.');
      }

      return {
        success: false,
        error: { _form: ['This email is already registered. Please sign in instead.'] },
      };
    }

    return {
      success: false,
      error: { _form: [error.message] },
    };
  }

  return await redirectToOtp(parsed.data.email);
}

/**
 * Sign in an existing user with email and password.
 *
 * Flow:
 * 1. Validate input with signInSchema
 * 2. Call Supabase auth.signInWithPassword()
 * 3. On success, redirect to /dashboard
 * 4. If email not confirmed, resend OTP and return requiresOtp flag
 * 5. On other errors, return { _form: [error.message] }
 */
export async function signIn(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const locale = await getLocale();
  const rawData = {
    email: formData.get('email'),
    password: formData.get('password'),
  };

  const parsed = signInSchema.safeParse(rawData);

  if (!parsed.success) {
    return {
      success: false,
      error: translateErrors(parsed.error.flatten().fieldErrors as Record<string, string[]>, locale),
    };
  }

  // Registration paused: only allow-listed emails may sign in. The `paused`
  // marker lets the UI show a friendly popup instead of a red error box.
  const signInGate = await loginAllowlistGate(parsed.data.email, locale);
  if (signInGate) return signInGate;

  // Per-IP rate limit FIRST — defends against credential stuffing
  // (per-email limit alone doesn't stop attackers rotating emails from one source).
  const headersList = await headers();
  const clientIp = headersList.get('x-forwarded-for')?.split(',')[0]?.trim()
                ?? headersList.get('x-real-ip')
                ?? 'unknown';

  const ipLimit = await checkRateLimitAsync(`signin-ip:${clientIp}`, { max: 30, windowSec: 600 });
  if (!ipLimit.allowed) {
    Sentry.captureMessage('signin_blocked_ip_rate_limit', {
      level: 'warning',
      tags: { auth_event: 'signin_blocked', reason: 'ip_rate_limit' },
      extra: { ip: clientIp },
    });
    return {
      success: false,
      error: { _form: [locale === 'ar' ? 'محاولات كثيرة من شبكتك، حاول لاحقا' : 'Too many attempts from your network. Try again later.'] },
    };
  }

  // Per-email rate limit: 10 attempts per email per 15 minutes
  const { allowed, retryAfterSec } = await checkRateLimitAsync(`signin:${parsed.data.email}`, { max: 10, windowSec: 900 });
  if (!allowed) {
    Sentry.captureMessage('signin_blocked_email_rate_limit', {
      level: 'warning',
      tags: { auth_event: 'signin_blocked', reason: 'email_rate_limit' },
    });
    return {
      success: false,
      error: { _form: [locale === 'ar' ? `محاولات كثيرة، جرب بعد ${Math.ceil(retryAfterSec / 60)} دقائق` : `Too many sign-in attempts. Try again in ${Math.ceil(retryAfterSec / 60)} minutes.`] },
    };
  }

  const supabase = await createServerClient();

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    // Capture every failed signin so Sentry alert can detect credential-stuffing waves
    Sentry.captureMessage('signin_failure', {
      level: 'warning',
      tags: { auth_event: 'signin_failure', error_code: (error as { code?: string }).code ?? 'unknown' },
    });

    // Check if the error is because email is not confirmed
    if (isEmailNotConfirmedError(error.message)) {
      // Resend OTP for email verification
      const { error: resendError } = await supabase.auth.resend({
        email: parsed.data.email,
        type: 'signup',
      });

      if (resendError) {
        if (isOtpResendCooldownError(resendError.message)) {
          return await redirectToOtp(parsed.data.email, 'A code was recently sent. Check your inbox and enter that code.');
        }

        return {
          success: false,
          error: { _form: [`Email not verified. Failed to resend code: ${resendError.message}`] },
        };
      }

      return await redirectToOtp(parsed.data.email);
    }

    return {
      success: false,
      error: { _form: [translateError(error.message, locale)] },
    };
  }

  // Check if user has 2FA enabled
  const {
    data: { user: signedInUser },
  } = await supabase.auth.getUser();

  if (signedInUser) {
    const adminClient = await createAdminClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: userData } = await (adminClient as any)
      .from('users')
      .select('id, email_2fa_enabled')
      .eq('external_auth_id', signedInUser.id)
      .single();

    if (userData?.email_2fa_enabled) {
      // Mark this session as pending 2FA on the SERVER (source of truth).
      // The cookie below is only for redirect UX — it is removable by the
      // client, so enforcement must rely on this DB flag (checked in the
      // dashboard layout / getCurrentUser), not on the cookie.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (adminClient as any)
        .from('users')
        .update({ two_factor_pending: true })
        .eq('id', userData.id);

      // Generate and send 2FA code
      await generate2FACode(userData.id, parsed.data.email);

      // Set 2FA pending cookie (signed with user ID to prevent fixation)
      const cookieStore = await cookies();
      cookieStore.set(TWO_FACTOR_PENDING_COOKIE, await sign2FACookieValue(signedInUser.id), {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 10 * 60, // 10 minutes
        path: '/',
      });

      redirect('/2fa');
    }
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

  // Demo visitors share one account, so don't sign the others out too.
  await supabase.auth.signOut({ scope: isDemoMode() ? 'local' : 'global' });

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

  // Rate limit: 3 attempts per email per 15 minutes
  const { allowed } = await checkRateLimitAsync(`reset:${parsed.data.email}`, { max: 3, windowSec: 900 });
  if (!allowed) {
    // Always return success to prevent enumeration
    return { success: true };
  }

  const supabase = await createServerClient();

  // Always attempt to send reset email. Supabase will silently no-op if email doesn't exist.
  // Never reveal whether an account exists — prevents email enumeration attacks.
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
  });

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

  // Registration paused: only allow-listed emails may verify a code and obtain
  // a session. Without this gate the OTP path bypasses the sign-in allow-list.
  const locale = await getLocale();
  const otpGate = await loginAllowlistGate(parsed.data.email, locale);
  if (otpGate) return otpGate;

  const supabase = await createServerClient();

  // Use type 'email' for OTP verification (type 'signup' is deprecated).
  const { data, error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.token,
    type: 'email',
  });

  if (error) {
    return {
      success: false,
      error: { _form: [error.message] },
    };
  }

  if (!data.session) {
    return {
      success: false,
      error: { _form: ['Code verified, but no session was created. Please sign in with your password.'] },
    };
  }

  // Clear the pending verification cookie on success
  const cookieStore = await cookies();
  cookieStore.delete(PENDING_VERIFICATION_COOKIE);

  // If this account has email-2FA enabled, route through the email challenge
  // rather than granting full access — keeps the OTP path consistent with
  // password sign-in (which sets two_factor_pending). Without this, a
  // 2FA-enabled account could obtain a verified session via OTP alone.
  if (data.user) {
    const adminClient = await createAdminClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: userData } = await (adminClient as any)
      .from('users')
      .select('id, email_2fa_enabled')
      .eq('external_auth_id', data.user.id)
      .single();

    if (userData?.email_2fa_enabled) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (adminClient as any)
        .from('users')
        .update({ two_factor_pending: true })
        .eq('id', userData.id);
      await generate2FACode(userData.id, parsed.data.email);
      cookieStore.set(TWO_FACTOR_PENDING_COOKIE, await sign2FACookieValue(data.user.id), {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 10 * 60,
        path: '/',
      });
      revalidatePath('/', 'layout');
      redirect('/2fa');
    }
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

  // Don't send codes to non-allow-listed emails during a registration pause.
  const locale = await getLocale();
  const resendGate = await loginAllowlistGate(parsed.data.email, locale);
  if (resendGate) return resendGate;

  // Rate limit: 3 resends per email per 5 minutes
  const { allowed } = await checkRateLimitAsync(`resend-otp:${parsed.data.email}`, { max: 3, windowSec: 300 });
  if (!allowed) {
    return {
      success: false,
      error: { _form: ['Too many resend attempts. Please wait a few minutes.'] },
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

  // Refresh pending email cookie so OTP page can be reopened after refresh/close.
  const cookieStore = await cookies();
  cookieStore.set(PENDING_VERIFICATION_COOKIE, parsed.data.email, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: OTP_PENDING_COOKIE_MAX_AGE_SECONDS,
    path: '/',
  });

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
  const adminClient = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (adminClient as any)
    .from('users')
    .update({ phone })
    .eq('external_auth_id', user.id);

  if (updateError) {
    return {
      success: false,
      error: { _form: [updateError.message] },
    };
  }

  // Also try to update auth (may not work in local dev)
  await supabase.auth.updateUser({ phone });

  revalidatePath('/dashboard/settings/security');
  return { success: true };
}

/**
 * Check if an email address already has an account.
 * Rate limited to prevent email enumeration attacks.
 */
export async function checkEmailExists(email: string): Promise<{ exists: boolean }> {
  const normalizedEmail = email.toLowerCase().trim();

  // Per-IP limit FIRST. The per-email limit below does NOT stop an attacker
  // enumerating a LIST of addresses (each email has its own budget), so without
  // a per-IP cap this is a free account-existence oracle — sensitive for a
  // health product. Mirrors the per-IP defense used in signIn.
  const headersList = await headers();
  const clientIp = headersList.get('x-forwarded-for')?.split(',')[0]?.trim()
                ?? headersList.get('x-real-ip')
                ?? 'unknown';
  const ipLimit = await checkRateLimitAsync(`email-check-ip:${clientIp}`, { max: 30, windowSec: 600 });
  if (!ipLimit.allowed) {
    return { exists: false };
  }

  // Per-email limit (defends against hammering a single address).
  const { allowed } = await checkRateLimitAsync(`email-check:${normalizedEmail}`, { max: 10, windowSec: 300 });
  if (!allowed) {
    // Return false to avoid revealing info under brute force
    return { exists: false };
  }

  const adminClient = await createAdminClient();

  const { data: existingUser } = await adminClient
    .from('users')
    .select('id')
    .eq('email', normalizedEmail)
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
  const locale = await getLocale();

  if (!isRegistrationOpen()) {
    return { success: false, error: { _form: [registrationPausedError(locale)] } };
  }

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
      error: translateErrors(parsed.error.flatten().fieldErrors as Record<string, string[]>, locale),
    };
  }

  // Block reserved admin emails from public signup
  const reservedEmails2 = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  if (reservedEmails2.includes(parsed.data.email.toLowerCase())) {
    return {
      success: false,
      error: { _form: [locale === 'ar' ? 'هذا الإيميل محجوز' : 'This email is reserved.'] },
    };
  }

  // Rate limit: 5 sign-up attempts per email per 15 minutes
  const { allowed } = await checkRateLimitAsync(`signup:${parsed.data.email}`, { max: 5, windowSec: 900 });
  if (!allowed) {
    return {
      success: false,
      error: { _form: [locale === 'ar' ? 'محاولات كثيرة، جرب بعدين' : 'Too many sign-up attempts. Please try again later.'] },
    };
  }

  // Validate first and last name
  const firstName = rawData.firstName?.toString().trim();
  const lastName = rawData.lastName?.toString().trim();

  if (!firstName || firstName.length < 1) {
    return {
      success: false,
      error: { firstName: [locale === 'ar' ? 'الاسم الأول مطلوب' : 'First name is required'] },
    };
  }

  if (!lastName || lastName.length < 1) {
    return {
      success: false,
      error: { lastName: [locale === 'ar' ? 'اسم العائلة مطلوب' : 'Last name is required'] },
    };
  }

  // Validate phone number
  const phone = formData.get('phone')?.toString().trim();
  if (!phone) {
    return {
      success: false,
      error: { phone: [locale === 'ar' ? 'رقم الجوال مطلوب' : 'Phone number is required'] },
    };
  }

  const { isValidPhoneNumber } = await import('libphonenumber-js');
  if (!isValidPhoneNumber(phone)) {
    return {
      success: false,
      error: { phone: [locale === 'ar' ? 'الرجاء إدخال رقم جوال صحيح' : 'Please enter a valid phone number'] },
    };
  }

  const supabase = await createServerClient();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        first_name: firstName,
        last_name: lastName,
        full_name: `${firstName} ${lastName}`,
        phone,
      },
    },
  });

  if (error) {
    if (isUserAlreadyRegisteredError(error.message)) {
      const { error: resendError } = await supabase.auth.resend({
        email: parsed.data.email,
        type: 'signup',
      });

      if (!resendError) {
        return await redirectToOtp(parsed.data.email);
      }

      if (isOtpResendCooldownError(resendError.message)) {
        return await redirectToOtp(parsed.data.email, 'A code was recently sent. Check your inbox and enter that code.');
      }

      return {
        success: false,
        error: { _form: ['This email is already registered. Please sign in instead.'] },
      };
    }

    return {
      success: false,
      error: { _form: [error.message] },
    };
  }

  return await redirectToOtp(parsed.data.email);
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
