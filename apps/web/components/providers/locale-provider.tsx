"use client";

import * as React from "react";
import { DirectionProvider } from "@workspace/ui/components/direction";
import {
  Locale,
  defaultLocale,
  getLocaleDirection,
  isRtlLocale,
} from "@/lib/i18n/config";

// Import translation files
import enMessages from "@/messages/en.json";
import arMessages from "@/messages/ar.json";
import { STORAGE_KEYS } from "@/lib/constants/storage-keys";
import { trackEvent } from "@/lib/analytics";

type Messages = typeof enMessages;

const messages: Record<Locale, Messages> = {
  en: enMessages,
  ar: arMessages,
};

interface LocaleContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  direction: "ltr" | "rtl";
  isRtl: boolean;
  t: (key: string) => string;
}

const LocaleContext = React.createContext<LocaleContextType | undefined>(
  undefined
);

export function useLocale() {
  const context = React.useContext(LocaleContext);
  if (!context) {
    throw new Error("useLocale must be used within a LocaleProvider");
  }
  return context;
}

// Storage key for locale preference
const LOCALE_STORAGE_KEY = STORAGE_KEYS.LOCALE;

interface LocaleProviderProps {
  children: React.ReactNode;
  initialLocale?: Locale;
  /**
   * When set, pins the provider to this locale and disables the
   * localStorage → cookie sync. Used on URL-routed public pages where
   * `params.lang` is the source of truth, not the cookie.
   * Updates re-pin the state (e.g. after client-side nav between
   * `/en/pricing` and `/ar/pricing`).
   */
  forceLocale?: Locale;
}

export function LocaleProvider({
  children,
  initialLocale,
  forceLocale,
}: LocaleProviderProps) {
  const [locale, setLocaleState] = React.useState<Locale>(
    forceLocale ?? initialLocale ?? defaultLocale
  );

  // Re-pin state when forceLocale changes (URL-driven nav between locales)
  React.useEffect(() => {
    if (forceLocale) setLocaleState(forceLocale);
  }, [forceLocale]);

  // Sync state with initialLocale changes — fires after every server render
  // (nav between /en/* and /ar/*, nav between cookie-based pages with a
  // freshly-set cookie, etc.). Without this, state is captured once at
  // mount and never updates as the user navigates, causing translations
  // to lag the URL/cookie.
  React.useEffect(() => {
    if (forceLocale) return;
    if (initialLocale) setLocaleState(initialLocale);
  }, [initialLocale, forceLocale]);

  // Load locale from localStorage on mount and sync to cookie.
  // Skip when forceLocale is set — URL is the source of truth on public pages.
  React.useEffect(() => {
    if (forceLocale) return;
    if (typeof window !== "undefined" && !initialLocale) {
      const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (stored === "en" || stored === "ar") {
        setLocaleState(stored);
        // Sync to cookie for server-side access
        document.cookie = `${LOCALE_STORAGE_KEY}=${stored};path=/;max-age=31536000;SameSite=Lax`;
      }
    }
  }, [initialLocale, forceLocale]);

  // Update document attributes when locale changes
  // Skip if data-force-ltr is set (shared/public pages are always English LTR)
  React.useEffect(() => {
    if (document.documentElement.hasAttribute("data-force-ltr")) return;
    const dir = getLocaleDirection(locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale]);

  const setLocale = React.useCallback((newLocale: Locale) => {
    setLocaleState(newLocale);
    if (typeof window !== "undefined") {
      localStorage.setItem(LOCALE_STORAGE_KEY, newLocale);
      // Also set cookie for server-side access (expires in 1 year)
      document.cookie = `${LOCALE_STORAGE_KEY}=${newLocale};path=/;max-age=31536000;SameSite=Lax`;
      trackEvent("language_changed", { locale: newLocale, direction: getLocaleDirection(newLocale) });
    }
  }, []);

  // Translation function
  const t = React.useCallback(
    (key: string): string => {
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
    },
    [locale]
  );

  const value = React.useMemo(
    () => ({
      locale,
      setLocale,
      direction: getLocaleDirection(locale),
      isRtl: isRtlLocale(locale),
      t,
    }),
    [locale, setLocale, t]
  );

  return (
    <LocaleContext.Provider value={value}>
      <DirectionProvider dir={getLocaleDirection(locale)}>
        {children}
      </DirectionProvider>
    </LocaleContext.Provider>
  );
}
