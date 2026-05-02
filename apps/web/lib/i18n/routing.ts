import { type Locale, locales } from "./config";

export const PUBLIC_PATHS = ["/", "/pricing", "/contact", "/privacy", "/terms"] as const;

const LOCALE_REGEX = new RegExp(`^/(${locales.join("|")})(?=/|$)`);

function isSupportedLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

/**
 * Strip a leading `/en` or `/ar` segment from a pathname.
 * `/en/pricing` → { locale: "en", rest: "/pricing" }
 * `/dashboard`  → { locale: null, rest: "/dashboard" }
 * `/en`         → { locale: "en", rest: "/" }
 */
export function extractLocaleFromPathname(
  pathname: string,
): { locale: Locale | null; rest: string } {
  const match = pathname.match(LOCALE_REGEX);
  if (!match || !match[1]) return { locale: null, rest: pathname };
  if (!isSupportedLocale(match[1])) return { locale: null, rest: pathname };
  const rest = pathname.slice(match[0].length) || "/";
  return { locale: match[1], rest };
}

/**
 * Build a locale-prefixed URL. The root path becomes `/en` (no trailing slash).
 */
export function localizedHref(locale: Locale, path: string): string {
  if (path === "/" || path === "") return `/${locale}`;
  return `/${locale}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * True if the pathname is one of our public pages (or the root).
 * Used by middleware to decide whether to 308-redirect to a locale-prefixed URL.
 */
export function isPublicPath(pathname: string): boolean {
  if (pathname === "/") return true;
  for (const p of PUBLIC_PATHS) {
    if (p === "/") continue;
    if (pathname === p || pathname.startsWith(`${p}/`)) return true;
  }
  return false;
}

/**
 * Pick the best supported locale from an Accept-Language header.
 * Honors q-weights, falls back to null if nothing matches.
 */
export function parseAcceptLanguage(header: string | null): Locale | null {
  if (!header) return null;
  const entries = header
    .split(",")
    .map((part) => {
      const [tagPart, ...params] = part.trim().split(";");
      const tag = (tagPart ?? "").trim().toLowerCase();
      const qParam = params.find((p) => p.trim().startsWith("q="));
      const q = qParam ? Number.parseFloat(qParam.split("=")[1] ?? "0") : 1;
      return { tag, q };
    })
    .filter((e) => e.tag && !Number.isNaN(e.q))
    .sort((a, b) => b.q - a.q);
  for (const { tag } of entries) {
    const primary = tag.split("-")[0];
    if (primary && isSupportedLocale(primary)) return primary;
  }
  return null;
}
