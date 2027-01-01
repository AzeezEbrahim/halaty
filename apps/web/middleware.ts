import { createAuthMiddleware, withAuthTimeout } from '@workspace/supabase/middleware';
import { createServerClient as createSupabaseSSRClient } from '@supabase/ssr';
import type { Database } from '@workspace/supabase/types';
import { type NextRequest, NextResponse } from 'next/server';
import { verify2FACookieValue } from '@/lib/constants/auth';
import {
  extractLocaleFromPathname,
  isPublicPath,
  parseAcceptLanguage,
} from '@/lib/i18n/routing';
import { LOCALE_COOKIE_NAME } from '@/lib/i18n/server';
import { isDemoMode } from '@/lib/constants/demo';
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

/**
 * Authoritative, DB-backed 2FA-pending check.
 *
 * The `halaty-2fa-pending` cookie is only a fast-path hint: a valid HMAC-signed
 * cookie proves the session is mid-2FA and cannot be forged for another user.
 * But the cookie is CLIENT-REMOVABLE (DevTools, a proxy that drops it, etc.),
 * so its ABSENCE is NOT proof that 2FA was satisfied — deleting it must never
 * open the gate. For gated surfaces we therefore consult the source of truth:
 * `users.two_factor_pending` (writable only by service_role via a DB trigger).
 *
 * Read-only client: we never persist cookies here. Session refresh is handled
 * by the auth middleware that runs afterward; `getUser()` still returns the
 * current user (validating/refreshing in-memory) so the flag read is correct.
 */
async function isTwoFactorPendingInDb(request: NextRequest): Promise<boolean> {
  if (isDemoMode()) return false; // no real accounts, so no 2FA

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) return false;

  const supabase = createSupabaseSSRClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll() {
        /* read-only probe — refresh is persisted by the auth middleware */
      },
    },
  });

  try {
    const {
      data: { user },
    } = await withAuthTimeout(supabase.auth.getUser());
    // Not authenticated → not our concern here; the route handler / auth
    // middleware will reject. Returning false avoids a needless DB round-trip.
    if (!user) return false;

    const { data } = await withAuthTimeout(
      supabase
        .from('users')
        .select('email_2fa_enabled, two_factor_pending')
        .eq('external_auth_id', user.id)
        .single(),
    );

    const flags = data as {
      email_2fa_enabled: boolean | null;
      two_factor_pending: boolean | null;
    } | null;

    return Boolean(flags?.email_2fa_enabled && flags?.two_factor_pending);
  } catch (error) {
    // Supabase unreachable. Returning false does NOT open the 2FA gate: this
    // probe only decides whether to force a redirect to /2fa, and the very next
    // step (`authMiddleware`) re-checks the session against the same dead
    // backend, fails closed, and redirects to the login route. The 2FA DAL
    // guard (`requireVerifiedUser`) is the second, authoritative layer.
    console.error('2FA pending probe failed; deferring to auth middleware:', error);
    return false;
  }
}

/** One year, in seconds — how long an explicit locale choice sticks. */
const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/**
 * Cookie sync: a locale-prefixed visit updates the cookie so the dashboard
 * (which has no locale prefix) inherits the choice made on a public page.
 */
function syncLocaleCookie(
  response: NextResponse,
  request: NextRequest,
  urlLocale: Locale,
): void {
  if (request.cookies.get(LOCALE_COOKIE_NAME)?.value === urlLocale) return;
  response.cookies.set(LOCALE_COOKIE_NAME, urlLocale, {
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    sameSite: 'lax',
    path: '/',
  });
}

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
  const PUBLIC_API_PREFIXES = ['/demo-api/', '/api/share/', '/api/webhooks/', '/api/billing/plan-pricing', '/api/auth/'];
  const isPublicApi = PUBLIC_API_PREFIXES.some(prefix => pathname.startsWith(prefix));

  // Skip middleware for public API routes — they handle their own auth
  if (isPublicApi) {
    return NextResponse.next();
  }

  // ─── Locale redirect: unprefixed public paths → /<locale>/<path> ───
  const { locale: urlLocale, rest: unprefixedPath } = extractLocaleFromPathname(pathname);
  if (!urlLocale && isPublicPath(pathname)) {
    const negotiated = negotiateLocale(request);
    const url = request.nextUrl.clone();
    url.pathname = pathname === '/' ? `/${negotiated}` : `/${negotiated}${pathname}`;
    return NextResponse.redirect(url, 308);
  }

  // ─── Public marketing pages: no auth work at all ───
  // /en, /ar, /en/pricing, /ar/terms, … render nothing user-specific — nothing
  // under app/(public) touches Supabase — so a session refresh here buys us
  // literally nothing while costing a round trip on every landing-page hit.
  // Worse, it couples the marketing site's availability to Supabase's: a paused
  // free-tier project (DNS record withdrawn) made supabase-js retry past
  // Vercel's 25s middleware cap and turned every visit into a 504.
  // We still set x-pathname — the (public) and root layouts derive the locale
  // from it — and still sync the locale cookie.
  if (urlLocale && isPublicPath(unprefixedPath)) {
    const publicResponse = NextResponse.next();
    publicResponse.headers.set('x-pathname', pathname);
    syncLocaleCookie(publicResponse, request, urlLocale);
    return publicResponse;
  }

  // A valid HMAC-signed cookie is sufficient proof of "pending" (unforgeable),
  // so we can short-circuit without a DB hit. But the cookie's ABSENCE proves
  // nothing — a client can delete it — so for gated surfaces (/dashboard and
  // authenticated /api/*) we fall back to the authoritative DB flag. This is
  // the security boundary: deleting the cookie no longer bypasses 2FA.
  const raw2FACookie = request.cookies.get(TWO_FACTOR_PENDING_COOKIE)?.value;
  const cookieSaysPending = raw2FACookie ? await verify2FACookieValue(raw2FACookie) : false;

  const isGatedSurface =
    pathname.startsWith('/dashboard') || pathname.startsWith('/api/');
  const has2FAPending =
    cookieSaysPending || (isGatedSurface ? await isTwoFactorPendingInDb(request) : false);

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

  if (urlLocale) syncLocaleCookie(nextResponse, request, urlLocale);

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
