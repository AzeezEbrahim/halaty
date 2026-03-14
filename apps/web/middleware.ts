import { createAuthMiddleware } from '@workspace/supabase/middleware';
import { type NextRequest, NextResponse } from 'next/server';

const TWO_FACTOR_PENDING_COOKIE = 'halaty-2fa-pending';

const authMiddleware = createAuthMiddleware({
  protectedRoutes: ['/dashboard'],
  publicRoutes: ['/', '/signup', '/reset-password', '/otp', '/share', '/auth', '/2fa', '/dashboard/settings/billing/success'],
  loginRoute: '/signup',
});

/**
 * Middleware for route protection + 2FA enforcement.
 *
 * Protects dashboard and settings routes, redirecting
 * unauthenticated users to the signup/auth page.
 *
 * When 2FA is pending (cookie set), blocks dashboard access
 * and redirects to /2fa.
 */
export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip middleware for API routes — they handle their own auth
  if (pathname.startsWith('/api/')) {
    return NextResponse.next();
  }

  const has2FAPending = request.cookies.get(TWO_FACTOR_PENDING_COOKIE)?.value;

  // If 2FA is pending, enforce /2fa for dashboard routes
  if (has2FAPending) {
    // Allow /2fa, /auth, and API routes
    if (pathname === '/2fa' || pathname.startsWith('/auth') || pathname.startsWith('/api/')) {
      return authMiddleware(request);
    }
    // Block dashboard access — redirect to /2fa
    if (pathname.startsWith('/dashboard')) {
      return NextResponse.redirect(new URL('/2fa', request.url));
    }
  }

  // If user hits /2fa without the cookie, redirect to dashboard
  if (pathname === '/2fa' && !has2FAPending) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  // Set the current pathname as a header so layouts can read it
  const response = await authMiddleware(request);
  (response as import('next/server').NextResponse).headers?.set('x-pathname', pathname);
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder assets
     */
    '/((?!_next/static|_next/image|favicon.ico|monitoring|ohif|.*\\.(?:svg|png|jpg|jpeg|gif|webp|js|css|wasm|map|ico)$).*)',
  ],
};
