import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/config";
import { getTranslations } from "@/lib/i18n/server";
import { getMetadataAlternates } from "@/lib/i18n/server-locale";
import PrivacyPageClient from "./privacy-client";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: Locale }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const t = await getTranslations(lang);
  return {
    title: { absolute: t("meta.privacy.title") },
    description: t("meta.privacy.description"),
    alternates: await getMetadataAlternates("/privacy", lang),
  };
}

export default function Page() {
  return <PrivacyPageClient />;
}
