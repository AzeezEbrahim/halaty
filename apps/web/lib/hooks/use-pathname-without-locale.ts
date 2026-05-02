"use client";

import { usePathname } from "next/navigation";
import { extractLocaleFromPathname } from "@/lib/i18n/routing";

/**
 * Return the current pathname with any leading `/en` or `/ar` stripped,
 * plus the locale that was stripped (or null if none).
 *
 * Useful for the language switcher: navigate from `/en/pricing` to
 * `/ar/pricing` by composing `${otherLocale}${pathnameWithoutLocale}`.
 */
export function usePathnameWithoutLocale() {
  const pathname = usePathname() ?? "/";
  const { locale, rest } = extractLocaleFromPathname(pathname);
  return { pathnameWithoutLocale: rest, currentUrlLocale: locale };
}
