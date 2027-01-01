import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/config";
import { getTranslations } from "@/lib/i18n/server";
import { getMetadataAlternates } from "@/lib/i18n/server-locale";
import { isDemoMode } from "@/lib/constants/demo";
import { FAQ_KEYS } from "@/lib/constants/faq";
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

export default async function Page({ params }: { params: Promise<{ lang: Locale }> }) {
  const { lang } = await params;
  const t = await getTranslations(lang);
  const faq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: lang,
    mainEntity: FAQ_KEYS.map((key) => ({
      "@type": "Question",
      name: t(`landing.faq.${key}.question`),
      acceptedAnswer: { "@type": "Answer", text: t(`landing.faq.${key}.answer`) },
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faq) }} />
      <LandingPageClient demoMode={isDemoMode()} />
    </>
  );
}
