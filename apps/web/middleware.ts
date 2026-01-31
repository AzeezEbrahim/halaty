import { createAuthMiddleware } from '@workspace/supabase/middleware';

/**
 * Middleware for route protection.
 *
 * Protects dashboard and settings routes, redirecting
 * unauthenticated users to the login page.
 */
export default createAuthMiddleware({
  protectedRoutes: ['/dashboard'],
  publicRoutes: ['/', '/login', '/signup', '/otp', '/forgot-password', '/reset-password', '/s', '/auth'],
  loginRoute: '/login',
});

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder assets
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
