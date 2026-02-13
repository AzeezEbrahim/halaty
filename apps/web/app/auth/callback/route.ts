import { createServerClient } from '@supabase/ssr';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@workspace/supabase/server';
import { TWO_FACTOR_PENDING_COOKIE } from '@/lib/constants/auth';

/**
 * Auth callback route handler.
 *
 * Handles email confirmation, OAuth callbacks, and password reset from Supabase.
 * Exchanges the auth code for a session and redirects appropriately.
 *
 * Query params:
 * - code: Auth code to exchange for session
 * - next: Redirect destination after auth (default: /dashboard)
 * - type: Auth type (recovery for password reset)
 * - token_hash: Token hash for password reset (alternative to code)
 */
export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const type = requestUrl.searchParams.get('type');
  // Validate `next` to prevent open redirect — only allow relative paths
  const rawNext = requestUrl.searchParams.get('next') ?? '/dashboard';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';

  // Track cookies that need to be set on the response
  const cookiesToSet: Array<{ name: string; value: string; options?: Record<string, unknown> }> = [];

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookies: Array<{ name: string; value: string; options?: Record<string, unknown> }>) {
          // Store cookies to be set on the redirect response
          cookies.forEach((cookie) => {
            cookiesToSet.push(cookie);
          });
        },
      },
    }
  );

  // Use configured app URL to avoid localhost/127.0.0.1 mismatch
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || requestUrl.origin;

  /**
   * Helper to create a redirect response with auth cookies.
   * This is necessary because NextResponse.redirect() creates a new response,
   * and cookies set via setAll() need to be manually applied.
   */
  function redirectWithCookies(path: string): NextResponse {
    const response = NextResponse.redirect(new URL(path, appUrl));
    cookiesToSet.forEach(({ name, value, options }) => {
      response.cookies.set(name, value, options as Parameters<typeof response.cookies.set>[2]);
    });
    return response;
  }

  function redirectTo(path: string): NextResponse {
    return NextResponse.redirect(new URL(path, appUrl));
  }

  /**
   * Helper to check if user has 2FA enabled and handle redirect.
   * Uses admin client to bypass RLS and check email_2fa_enabled.
   */
  async function check2FAAndRedirect(destination: string): Promise<NextResponse> {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return redirectWithCookies(destination);

      // Use admin client to check 2FA status
      const adminUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const adminKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!adminUrl || !adminKey) return redirectWithCookies(destination);

      const admin = createSupabaseClient<Database>(adminUrl, adminKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: userData } = await (admin as any)
        .from('users')
        .select('id, email, email_2fa_enabled')
        .eq('external_auth_id', user.id)
        .single();

      if (userData?.email_2fa_enabled && userData.email) {
        // Generate 2FA code
        const array = new Uint32Array(1);
        globalThis.crypto.getRandomValues(array);
        const code2fa = String(array[0]! % 1000000).padStart(6, '0');
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

        // Invalidate old codes
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (admin as any)
          .from('email_2fa_codes')
          .update({ used: true })
          .eq('user_id', userData.id)
          .eq('used', false);

        // Insert new code
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (admin as any)
          .from('email_2fa_codes')
          .insert({
            user_id: userData.id,
            code: code2fa,
            expires_at: expiresAt.toISOString(),
          });

        // Send email (dynamic import to keep route handler light)
        const { sendEmail } = await import('@/lib/email/send');
        const { render2FAEmail } = await import('@/lib/email/templates/two-factor');
        await sendEmail({
          to: userData.email,
          subject: 'Your Halaty Verification Code',
          html: render2FAEmail(code2fa),
        });

        // Set 2FA pending cookie and redirect to /2fa
        const response = redirectWithCookies('/2fa');
        response.cookies.set(TWO_FACTOR_PENDING_COOKIE, 'true', {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 10 * 60,
          path: '/',
        });
        return response;
      }
    } catch (err) {
      console.error('[auth/callback] 2FA check error:', err);
    }

    return redirectWithCookies(destination);
  }

  // Handle code-based auth (email confirmation, OAuth, PKCE password reset)
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      // For password recovery, redirect to reset-password page
      if (type === 'recovery' || next === '/reset-password') {
        return redirectWithCookies('/reset-password');
      }
      // Successful authentication - check 2FA before allowing dashboard access
      return await check2FAAndRedirect(next);
    }

    // If code exchange failed for recovery, redirect to forgot-password with error
    // This happens when PKCE code verifier is not available (e.g., different browser session)
    if (type === 'recovery' || next === '/reset-password') {
      console.error('Password reset code exchange failed:', error);
      return redirectTo('/signup?error=reset_link_expired');
    }
  }

  // Handle token_hash-based auth (password reset flow via verifyOtp)
  if (tokenHash && type === 'recovery') {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'recovery',
    });

    if (!error) {
      return redirectWithCookies('/reset-password');
    }

    // Token hash verification failed - show specific error
    console.error('Token hash verification error:', error);
    const errorMessage = error.message || 'auth_callback_error';
    return redirectTo(`/signup?error=${encodeURIComponent(errorMessage)}`);
  }

  // Handle token_hash-based auth (email confirmation via link in email)
  if (tokenHash && type === 'signup') {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'signup',
    });

    if (!error) {
      return redirectWithCookies('/dashboard');
    }

    // Token hash verification failed - show specific error
    console.error('Email confirmation token hash verification error:', error);
    const errorMessage = error.message || 'auth_callback_error';
    return redirectTo(`/signup?error=${encodeURIComponent(errorMessage)}`);
  }

  // Handle token_hash-based auth for email_change type
  if (tokenHash && type === 'email_change') {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'email_change',
    });

    if (!error) {
      return redirectWithCookies('/dashboard/settings/security?email_updated=true');
    }

    // Token hash verification failed - show specific error
    console.error('Email change token hash verification error:', error);
    const errorMessage = error.message || 'auth_callback_error';
    return redirectTo(`/signup?error=${encodeURIComponent(errorMessage)}`);
  }

  // Check for error params from Supabase (expired links, etc.)
  const error = requestUrl.searchParams.get('error');
  const errorDescription = requestUrl.searchParams.get('error_description');

  if (error) {
    const message = errorDescription || error;
    // If there's a next param (e.g. from linkIdentity), redirect back there with the error
    if (next !== '/dashboard') {
      const separator = next.includes('?') ? '&' : '?';
      return redirectWithCookies(`${next}${separator}error=${encodeURIComponent(message)}`);
    }
    return redirectTo(`/signup?error=${encodeURIComponent(message)}`);
  }

  // Auth callback error - redirect to login with error message
  return redirectTo('/signup?error=auth_callback_error');
}
