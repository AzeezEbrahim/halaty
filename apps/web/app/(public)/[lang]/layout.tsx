import { notFound } from "next/navigation";
import { type Locale, locales } from "@/lib/i18n/config";
import { LocaleProvider } from "@/components/providers/locale-provider";

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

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
  return (
    <LocaleProvider forceLocale={lang as Locale}>
      {children}
    </LocaleProvider>
  );
}
