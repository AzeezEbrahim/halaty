import { createAuthMiddleware } from '@workspace/supabase/middleware';
import { type NextRequest, NextResponse } from 'next/server';
import { verify2FACookieValue } from '@/lib/constants/auth';
import {
  extractLocaleFromPathname,
  isPublicPath,
  parseAcceptLanguage,
} from '@/lib/i18n/routing';
import { LOCALE_COOKIE_NAME } from '@/lib/i18n/server';
import { type Locale, locales } from '@/lib/i18n/config';

const TWO_FACTOR_PENDING_COOKIE = 'halaty-2fa-pending';

const authMiddleware = createAuthMiddleware({
  protectedRoutes: ['/dashboard'],
  publicRoutes: ['/', '/signup', '/reset-password', '/otp', '/share', '/auth', '/2fa', '/dashboard/settings/billing/success'],
  loginRoute: '/signup',
});

function isSupportedLocale(value: string | undefined): value is Locale {
  return value !== undefined && (locales as readonly string[]).includes(value);
}

/**
 * ISO 3166-1 alpha-2 codes for countries where Arabic is the primary or
 * widely-used language. Used to pick a default locale for first-time
 * visitors before they explicitly choose. Cloudflare provides the country
 * via the `cf-ipcountry` header; in dev (no Cloudflare) this header is
 * absent so the fallback chain hits Accept-Language and then English.
 */
const ARABIC_SPEAKING_COUNTRIES: ReadonlySet<string> = new Set([
  'SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'JO', 'LB', 'SY', 'IQ',
  'EG', 'LY', 'TN', 'DZ', 'MA', 'SD', 'YE', 'PS', 'MR', 'SO', 'DJ', 'KM',
]);

function negotiateLocale(request: NextRequest): Locale {
  // 1. Cookie — explicit user choice always wins.
  const cookieLocale = request.cookies.get(LOCALE_COOKIE_NAME)?.value;
  if (isSupportedLocale(cookieLocale)) return cookieLocale;

  // 2. Geo via Cloudflare's cf-ipcountry — visitor in an Arabic-speaking
  //    country gets ar by default.
  const country = request.headers.get('cf-ipcountry')?.toUpperCase();
  if (country && ARABIC_SPEAKING_COUNTRIES.has(country)) return 'ar';

  // 3. Accept-Language — catches Arabic speakers outside Arabic-speaking
  //    countries (diaspora) who explicitly set their browser to Arabic.
  if (parseAcceptLanguage(request.headers.get('accept-language')) === 'ar') return 'ar';

  // 4. Default English.
  return 'en';
}

/**
 * Middleware for route protection + 2FA enforcement + locale routing.
 *
 * Locale routing (public pages only):
 * - `/`, `/pricing`, `/contact`, `/privacy`, `/terms` — 308-redirected
 *   to `/<locale>/...` based on cookie → Accept-Language → 'en'.
 * - `/<en|ar>/...` — passed through; cookie is synced if it disagrees
 *   with the URL locale, so a later /dashboard visit inherits the choice.
 *
 * Auth and dashboard routes are left at their unprefixed paths and use
 * the cookie for locale (unchanged behavior).
 */
export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Public API routes that don't need 2FA enforcement
  const PUBLIC_API_PREFIXES = ['/api/share/', '/api/webhooks/', '/api/billing/plan-pricing', '/api/auth/'];
  const isPublicApi = PUBLIC_API_PREFIXES.some(prefix => pathname.startsWith(prefix));

  // Skip middleware for public API routes — they handle their own auth
  if (pathname.startsWith('/api/') && isPublicApi) {
    return NextResponse.next();
  }

  // ─── Locale redirect: unprefixed public paths → /<locale>/<path> ───
  const { locale: urlLocale } = extractLocaleFromPathname(pathname);
  if (!urlLocale && isPublicPath(pathname)) {
    const negotiated = negotiateLocale(request);
    const url = request.nextUrl.clone();
    url.pathname = pathname === '/' ? `/${negotiated}` : `/${negotiated}${pathname}`;
    return NextResponse.redirect(url, 308);
  }

  const raw2FACookie = request.cookies.get(TWO_FACTOR_PENDING_COOKIE)?.value;
  // Only treat as pending if the cookie has a valid HMAC signature
  const has2FAPending = raw2FACookie ? await verify2FACookieValue(raw2FACookie) : false;

  // If 2FA is pending, block all authenticated API routes too
  if (has2FAPending && pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: '2FA verification required' },
      { status: 403 }
    );
  }

  // If 2FA is pending, enforce /2fa for dashboard routes
  if (has2FAPending) {
    // Allow /2fa and /auth pages
    if (pathname === '/2fa' || pathname.startsWith('/auth')) {
      return authMiddleware(request);
    }
    // Block dashboard access — redirect to /2fa
    if (pathname.startsWith('/dashboard')) {
      return NextResponse.redirect(new URL('/2fa', request.url));
    }
  }

  // NOTE: We intentionally do NOT redirect /2fa → /dashboard based on the
  // cookie. The /2fa page self-gates on the server-side two_factor_pending
  // flag and redirects verified users itself. A cookie-based redirect here
  // would fight the dashboard layout's DB-based gate and cause a redirect
  // loop if the cookie is deleted.

  // Set the current pathname as a header so layouts can read it
  const response = await authMiddleware(request);
  const nextResponse = response as NextResponse;
  nextResponse.headers?.set('x-pathname', pathname);

  // ─── Cookie sync: locale-prefixed visits update the cookie so the
  // dashboard inherits the choice the user just made on a public page.
  if (urlLocale) {
    const cookieLocale = request.cookies.get(LOCALE_COOKIE_NAME)?.value;
    if (cookieLocale !== urlLocale) {
      nextResponse.cookies.set(LOCALE_COOKIE_NAME, urlLocale, {
        maxAge: 31536000,
        sameSite: 'lax',
        path: '/',
      });
    }
  }

  return nextResponse;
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
