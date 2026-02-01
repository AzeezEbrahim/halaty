import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@workspace/supabase/server';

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
  const next = requestUrl.searchParams.get('next') ?? '/dashboard';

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

  // Handle code-based auth (email confirmation, OAuth, PKCE password reset)
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      // For password recovery, redirect to reset-password page
      if (type === 'recovery' || next === '/reset-password') {
        return redirectWithCookies('/reset-password');
      }
      // Successful authentication - redirect to intended destination
      return redirectWithCookies(next);
    }

    // If code exchange failed for recovery, redirect to forgot-password with error
    // This happens when PKCE code verifier is not available (e.g., different browser session)
    if (type === 'recovery' || next === '/reset-password') {
      console.error('Password reset code exchange failed:', error);
      return redirectTo('/forgot-password?error=reset_link_expired');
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
    return redirectTo(`/forgot-password?error=${encodeURIComponent(errorMessage)}`);
  }

  // Check for error params from Supabase (expired links, etc.)
  const error = requestUrl.searchParams.get('error');
  const errorDescription = requestUrl.searchParams.get('error_description');

  if (error) {
    const message = errorDescription || error;
    return redirectTo(`/login?error=${encodeURIComponent(message)}`);
  }

  // Auth callback error - redirect to login with error message
  return redirectTo('/login?error=auth_callback_error');
}
