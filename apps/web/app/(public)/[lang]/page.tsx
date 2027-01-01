import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/config";
import { getTranslations } from "@/lib/i18n/server";
import { getMetadataAlternates } from "@/lib/i18n/server-locale";
import { isDemoMode } from "@/lib/constants/demo";
import LandingPageClient from "./page-client";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: Locale }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const t = await getTranslations(lang);
  return {
    title: { absolute: t("meta.landing.title") },
    description: t("meta.landing.description"),
    alternates: await getMetadataAlternates("/", lang),
  };
}

export default function Page() {
  return <LandingPageClient demoMode={isDemoMode()} />;
}
