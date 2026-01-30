import { createServerClient } from '@supabase/ssr';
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
  await supabase.auth.getUser();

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

    // Allow public routes
    if (publicRoutes.some((route) => pathname.startsWith(route))) {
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

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      // Redirect to login
      const url = new URL(request.nextUrl);
      url.pathname = loginRoute;
      url.searchParams.set('redirectTo', pathname);
      return NextResponse.redirect(url);
    }

    return supabaseResponse;
  };
}

export type { Database };
