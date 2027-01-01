import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SHOW_PRICING } from "@/lib/constants/site";
import { localizedHref } from "@/lib/i18n/routing";
import type { Locale } from "@/lib/i18n/config";
import { getTranslations } from "@/lib/i18n/server";
import { getMetadataAlternates } from "@/lib/i18n/server-locale";
import PricingPageClient from "./pricing-client";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: Locale }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const t = await getTranslations(lang);
  return {
    title: { absolute: t("meta.pricing.title") },
    description: t("meta.pricing.description"),
    alternates: await getMetadataAlternates("/pricing", lang),
  };
}

export default async function Page({ params }: { params: Promise<{ lang: Locale }> }) {
  const { lang } = await params;
  if (!SHOW_PRICING) redirect(localizedHref(lang, "/"));
  return <PricingPageClient />;
}
