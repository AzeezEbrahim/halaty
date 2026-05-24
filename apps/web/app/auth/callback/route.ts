import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient, createServerClient } from '@workspace/supabase/server';
import { TWO_FACTOR_PENDING_COOKIE, sign2FACookieValue } from '@/lib/constants/auth';
import { isRegistrationOpen } from '@/lib/constants/registration';
import { isLoginAllowed } from '@/lib/auth/login-allowlist';

/**
 * Auth callback route handler (GET /auth/callback).
 *
 * Handles:
 * 1. PKCE code exchange (OAuth + recovery links)
 * 2. token_hash verification (recovery/email change fallback)
 * 3. Supabase error redirects
 *
 * Next.js 16 note:
 * Use the shared server client that writes cookies through next/headers cookies().
 * Avoid manual redirect-response cookie aggregation patterns.
 */
export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const type = requestUrl.searchParams.get('type');

  // Validate `next` to prevent open redirect — only allow relative paths.
  // Reject protocol-relative (`//host`) AND backslash forms (`/\host`, `/\/host`):
  // the WHATWG URL parser treats `\` as `/`, so `/\evil.com` resolves to a
  // cross-origin URL. Require a leading `/` that is not followed by `/` or `\`.
  const rawNext = requestUrl.searchParams.get('next') ?? '/dashboard';
  const isSafeRelativePath =
    rawNext.startsWith('/') &&
    !rawNext.startsWith('//') &&
    !rawNext.startsWith('/\\') &&
    !rawNext.includes('\\');
  const next = isSafeRelativePath ? rawNext : '/dashboard';

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || requestUrl.origin;
  const supabase = await createServerClient();

  function redirectTo(path: string): NextResponse {
    return NextResponse.redirect(new URL(path, appUrl));
  }

  const isRecovery = type === 'recovery' || next === '/reset-password';

  // 1) PKCE code exchange
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      console.error('[auth/callback] Code exchange failed:', error.message);
      return redirectTo(`/signup?error=${isRecovery ? 'reset_link_expired' : 'confirmation_failed'}`);
    }

    if (isRecovery) {
      return redirectTo('/reset-password');
    }

    return handle2FACheck(data.user?.id, next);
  }

  // 2) token_hash verification fallback
  if (tokenHash && type) {
    const otpType = type as 'signup' | 'recovery' | 'email_change';
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpType,
    });

    if (error) {
      console.error(`[auth/callback] Token hash verification failed (${otpType}):`, error.message);
      return redirectTo(`/signup?error=${otpType === 'recovery' ? 'reset_link_expired' : 'confirmation_failed'}`);
    }

    if (otpType === 'recovery') {
      return redirectTo('/reset-password');
    }
    if (otpType === 'email_change') {
      return redirectTo('/dashboard/settings/security?email_updated=true');
    }

    return handle2FACheck(data.user?.id, '/dashboard');
  }

  // 3) Error params from Supabase
  const errorParam = requestUrl.searchParams.get('error');
  const errorDescription = requestUrl.searchParams.get('error_description');
  if (errorParam) {
    const message = errorDescription || errorParam;
    console.error('[auth/callback] Supabase error:', errorParam, message);
    if (next !== '/dashboard') {
      const separator = next.includes('?') ? '&' : '?';
      return redirectTo(`${next}${separator}error=${encodeURIComponent(message)}`);
    }
    return redirectTo(`/signup?error=${encodeURIComponent(message)}`);
  }

  return redirectTo('/signup?error=invalid_callback');

  async function handle2FACheck(authUserId: string | undefined, destination: string): Promise<NextResponse> {
    if (!authUserId) {
      return redirectTo(destination);
    }

    try {
      const admin = await createAdminClient();

      const { data: userData } = await admin
        .from('users')
        .select('id, email, email_2fa_enabled, created_at')
        .eq('external_auth_id', authUserId)
        .single();

      // Registration paused: only allow-listed emails may sign in (email or
      // Google). Everyone else is blocked, and if the on_auth_user_created
      // trigger just created a brand-new account for them, it's cleaned up.
      if (!isRegistrationOpen()) {
        const email = userData?.email ?? null;
        const allowed = email ? await isLoginAllowed(email) : false;
        if (!allowed) {
          const createdAt = userData?.created_at ? new Date(userData.created_at).getTime() : 0;
          const isNewAccount = !userData || (Date.now() - createdAt < 2 * 60 * 1000);
          if (isNewAccount) {
            try {
              await admin.auth.admin.deleteUser(authUserId);
            } catch (err) {
              console.error('[auth/callback] Failed to remove blocked new account:', err);
            }
          }
          return redirectTo('/signup?error=registration_closed');
        }
      }

      if (userData?.email_2fa_enabled && userData.email) {
        const array = new Uint32Array(1);
        globalThis.crypto.getRandomValues(array);
        const code2fa = String(array[0]! % 1000000).padStart(6, '0');
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

        await admin
          .from('email_2fa_codes')
          .update({ used: true })
          .eq('user_id', userData.id)
          .eq('used', false);

        await admin
          .from('email_2fa_codes')
          .insert({
            user_id: userData.id,
            code: code2fa,
            expires_at: expiresAt.toISOString(),
          });

        // Mark the session pending 2FA server-side (source of truth).
        await admin
          .from('users')
          .update({ two_factor_pending: true })
          .eq('id', userData.id);

        const { sendEmail } = await import('@/lib/email/send');
        const { render2FAEmail } = await import('@/lib/email/templates/two-factor');
        await sendEmail({
          to: userData.email,
          subject: 'Your Halaty Verification Code',
          html: render2FAEmail(code2fa),
        });

        const response = redirectTo('/2fa');
        response.cookies.set(TWO_FACTOR_PENDING_COOKIE, await sign2FACookieValue(authUserId), {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 10 * 60,
          path: '/',
        });
        return response;
      }
    } catch (error) {
      console.error('[auth/callback] 2FA check error:', error);
    }

    return redirectTo(destination);
  }
}
