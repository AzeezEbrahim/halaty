import { createServerClient } from '@workspace/supabase/server';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Auth callback route handler.
 *
 * Handles email confirmation and OAuth callbacks from Supabase.
 * Exchanges the auth code for a session and redirects to the dashboard.
 *
 * Query params:
 * - code: Auth code to exchange for session
 * - next: Redirect destination after auth (default: /dashboard)
 */
export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const next = requestUrl.searchParams.get('next') ?? '/dashboard';

  if (code) {
    const supabase = await createServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      // Successful authentication - redirect to intended destination
      return NextResponse.redirect(new URL(next, requestUrl.origin));
    }
  }

  // Auth callback error - redirect to login with error message
  return NextResponse.redirect(
    new URL('/login?error=auth_callback_error', requestUrl.origin)
  );
}
