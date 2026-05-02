import { notFound } from "next/navigation";
import { locales } from "@/lib/i18n/config";

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

/**
 * Layout for the public locale route group. Validates that `lang` is a
 * supported locale (else 404). Does NOT wrap children in a LocaleProvider
 * — the root layout's LocaleProvider already receives `initialLocale`
 * derived from the URL via the `x-pathname` header set by middleware,
 * and the provider syncs state on every initialLocale change. Wrapping
 * here would create a nested context that gets unmounted on navigation
 * to /signup, /dashboard, etc. — leaving the root provider stuck on
 * the original locale.
 */
export default async function PublicLangLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!(locales as readonly string[]).includes(lang)) {
    notFound();
  }
  return <>{children}</>;
}
