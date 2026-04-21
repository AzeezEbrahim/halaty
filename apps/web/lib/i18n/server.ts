import { cookies } from "next/headers";
import type { Locale } from "./config";
import { defaultLocale } from "./config";

// Import translation files
import enMessages from "@/messages/en.json";
import arMessages from "@/messages/ar.json";

type Messages = typeof enMessages;

const messages: Record<Locale, Messages> = {
  en: enMessages,
  ar: arMessages,
};

export const LOCALE_COOKIE_NAME = "halaty-locale";

/**
 * Get the current locale from cookies (server-side)
 */
export async function getLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get(LOCALE_COOKIE_NAME);

  if (localeCookie?.value === "en" || localeCookie?.value === "ar") {
    return localeCookie.value;
  }

  return defaultLocale;
}

/**
 * Get a translation function for server components
 */
export async function getTranslations() {
  const locale = await getLocale();

  return function t(key: string): string {
    const keys = key.split(".");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let value: any = messages[locale];

    for (const k of keys) {
      if (value && typeof value === "object" && k in value) {
        value = value[k];
      } else {
        // Key not found, return the key itself
        return key;
      }
    }

    return typeof value === "string" ? value : key;
  };
}

/**
 * Get translations and locale together
 */
export async function getI18n() {
  const locale = await getLocale();
  const t = await getTranslations();

  return { locale, t };
}
