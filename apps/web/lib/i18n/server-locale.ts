import "server-only";
import { cookies, headers } from "next/headers";
import type { Metadata } from "next";
import { type Locale, locales, defaultLocale } from "./config";
import { LOCALE_COOKIE_NAME } from "./server";
import { extractLocaleFromPathname, localizedHref } from "./routing";

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://halaty.org";

/**
 * Resolve the locale for the current request.
 * URL prefix wins (read from `x-pathname` header set by middleware),
 * then cookie, then `defaultLocale`. Used by the root layout so
 * `<html lang dir>` matches the URL on public pages.
 */
export async function getLocaleFromRequest(): Promise<Locale> {
  const headersList = await headers();
  const pathname = headersList.get("x-pathname") ?? "";
  const { locale: urlLocale } = extractLocaleFromPathname(pathname);
  if (urlLocale) return urlLocale;

  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
  if (cookieValue === "en" || cookieValue === "ar") return cookieValue;

  return defaultLocale;
}

/**
 * Build the `alternates` block for a public page's metadata.
 * Emits canonical for current locale plus en/ar/x-default hreflang.
 * Pass `locale` from page params to avoid re-reading headers.
 */
export async function getMetadataAlternates(
  path: string,
  locale?: Locale,
): Promise<NonNullable<Metadata["alternates"]>> {
  const currentLocale = locale ?? (await getLocaleFromRequest());
  const languages: Record<string, string> = {};
  for (const lang of locales) {
    languages[lang] = `${SITE_URL}${localizedHref(lang, path)}`;
  }
  languages["x-default"] = `${SITE_URL}${localizedHref("en", path)}`;
  return {
    canonical: `${SITE_URL}${localizedHref(currentLocale, path)}`,
    languages,
  };
}
