import { createServerClient } from '@supabase/ssr';
import { demoOptions } from './server';
import { isAuthApiError } from '@supabase/supabase-js';
import type { Database } from './types/database.js';

// Type for cookie options - compatible with Next.js
interface CookieOptions {
  domain?: string;
  expires?: Date;
  httpOnly?: boolean;
  maxAge?: number;
  path?: string;
  priority?: 'low' | 'medium' | 'high';
  sameSite?: boolean | 'lax' | 'strict' | 'none';
  secure?: boolean;
}

interface CookieToSet {
  name: string;
  value: string;
  options?: CookieOptions;
}

// Types for Next.js request/response - lightweight definitions
export interface NextRequestLike {
  nextUrl: URL;
  cookies: {
    getAll(): Array<{ name: string; value: string }>;
    set(name: string, value: string): void;
  };
}

export interface NextResponseLike {
  cookies: {
    set(name: string, value: string, options?: CookieOptions): void;
  };
}

// Dynamic import type
type NextResponseType = {
  next(options?: { request: NextRequestLike }): NextResponseLike;
  redirect(url: URL): NextResponseLike;
};

/**
 * Fallback cap for a single Supabase auth call made from middleware.
 * Override with `SUPABASE_AUTH_TIMEOUT_MS` (see .env.production.example).
 *
 * Why this exists: supabase-js retries a failed auth fetch on an exponential
 * backoff (200ms * 2^attempt) and only stops once the NEXT backoff would push
 * it past AUTO_REFRESH_TICK_DURATION_MS (30s, see @supabase/auth-js constants).
 * Vercel kills middleware at 25s, so an unreachable Supabase host — a paused
 * free-tier project drops its DNS record entirely — hangs the retry loop past
 * the platform limit and every request 504s instead of degrading to
 * "logged out". A per-fetch AbortSignal does NOT help: aborting one attempt
 * just starts the next. The cap has to wrap the whole call.
 */
const DEFAULT_AUTH_TIMEOUT_MS = 3000;

function authTimeoutMs(): number {
  const parsed = Number.parseInt(process.env.SUPABASE_AUTH_TIMEOUT_MS ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_AUTH_TIMEOUT_MS;
}

/** Thrown when a Supabase call exceeds the middleware budget. */
export class AuthTimeoutError extends Error {
  constructor(ms: number) {
    super(`Supabase auth call exceeded ${ms}ms middleware budget`);
    this.name = 'AuthTimeoutError';
  }
}

/**
 * Race a promise against the middleware budget.
 *
 * The losing promise is left dangling on purpose — we cannot cancel supabase-js
 * mid-retry, and on a serverless invocation it dies with the request anyway.
 * What matters is that middleware always returns well inside the platform cap.
 */
export async function withAuthTimeout<T>(
  promise: PromiseLike<T>,
  ms: number = authTimeoutMs(),
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new AuthTimeoutError(ms)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Update Supabase auth session in middleware.
 * Call this in your middleware.ts to refresh auth tokens.
 *
 * Usage in middleware.ts:
 * ```ts
 * import { updateSession } from '@workspace/supabase/middleware';
 *
 * export async function middleware(request: NextRequest) {
 *   return await updateSession(request);
 * }
 * ```
 */
export async function updateSession(request: NextRequestLike) {
  // Dynamic import to avoid bundling issues
  const { NextResponse } = await import('next/server') as { NextResponse: NextResponseType };

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    // Return early if Supabase is not configured
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    ...(await demoOptions()),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Refresh the session if it exists
  // This is important for Server Components to read fresh session data
  try {
    await withAuthTimeout(supabase.auth.getUser());
  } catch (error) {
    // Handle refresh_token_already_used errors gracefully
    // This can happen when multiple concurrent requests try to refresh the same token
    // Use isAuthApiError helper as recommended by Supabase
    const isTokenRaceCondition = isAuthApiError(error) &&
      error.code === 'refresh_token_already_used';

    if (isTokenRaceCondition) {
      // Silent - this is a normal race condition
      // The client will have the correct token from the request that succeeded
    } else if (error instanceof AuthTimeoutError) {
      // Supabase unreachable/slow. This path is session REFRESH only, so the
      // safe degradation is to serve the request with the cookies we already
      // have: an unrelated outage must not take the whole site down. Protected
      // routes are unaffected — they run the fail-closed branch below.
      console.error('Auth session refresh timed out; serving without refresh:', error.message);
    } else {
      // Log unexpected errors but don't crash
      console.error('Auth session refresh error:', error);
    }
  }

  return supabaseResponse;
}

/**
 * Create a middleware that protects routes requiring authentication.
 *
 * Usage:
 * ```ts
 * import { createAuthMiddleware } from '@workspace/supabase/middleware';
 *
 * const authMiddleware = createAuthMiddleware({
 *   protectedRoutes: ['/dashboard', '/settings'],
 *   loginRoute: '/login',
 * });
 *
 * export async function middleware(request: NextRequest) {
 *   return await authMiddleware(request);
 * }
 * ```
 */
export function createAuthMiddleware(options: {
  protectedRoutes: string[];
  loginRoute: string;
  publicRoutes?: string[];
}) {
  const { protectedRoutes, loginRoute, publicRoutes = [] } = options;

  return async function authMiddleware(request: NextRequestLike) {
    const { NextResponse } = await import('next/server') as { NextResponse: NextResponseType };
    const { pathname } = request.nextUrl;

    // Allow public routes (exact match for '/' to avoid matching all paths)
    if (publicRoutes.some((route) => route === '/' ? pathname === '/' : pathname.startsWith(route))) {
      return await updateSession(request);
    }

    // Check if route is protected
    const isProtected = protectedRoutes.some((route) =>
      pathname.startsWith(route)
    );

    if (!isProtected) {
      return await updateSession(request);
    }

    // For protected routes, verify authentication
    let supabaseResponse = NextResponse.next({
      request,
    });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      return supabaseResponse;
    }

    const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
      ...(await demoOptions()),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    });

    // Try to get user
    let user = null;
    let hitRaceCondition = false;

    try {
      const { data } = await withAuthTimeout(supabase.auth.getUser());
      user = data.user;
    } catch (error) {
      // Handle refresh_token_already_used errors gracefully
      // Use isAuthApiError helper as recommended by Supabase
      const isTokenRaceCondition = isAuthApiError(error) &&
        error.code === 'refresh_token_already_used';

      if (isTokenRaceCondition) {
        // Token was refreshed by another concurrent request
        // Don't redirect - defer to client which has the correct token
        // See: https://supabase.com/docs/guides/auth/server-side/advanced-guide
        hitRaceCondition = true;
      } else if (error instanceof AuthTimeoutError) {
        // Deliberately FAIL CLOSED: `user` stays null, so the redirect below
        // sends the visitor to the login route. We must never admit anyone to a
        // protected route on the strength of "we couldn't check" — an auth
        // outage is not authentication.
        console.error('Auth getUser timed out in protected route; failing closed:', error.message);
      } else {
        // Log unexpected errors but don't crash
        console.error('Auth getUser error in protected route:', error);
      }
    }

    // If we hit a race condition, let the request through
    // The client will have the correct auth state from the parallel request that succeeded
    if (hitRaceCondition) {
      return supabaseResponse;
    }

    if (!user) {
      // Redirect to login only if we're truly not authenticated
      const url = new URL(request.nextUrl);
      url.pathname = loginRoute;
      url.searchParams.set('redirectTo', pathname);
      return NextResponse.redirect(url);
    }

    return supabaseResponse;
  };
}

export type { Database };
