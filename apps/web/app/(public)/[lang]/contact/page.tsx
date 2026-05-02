import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/config";
import { getTranslations } from "@/lib/i18n/server";
import { getMetadataAlternates } from "@/lib/i18n/server-locale";
import { ContactSection } from "@/components/contact-section";
import { SiteFooter } from "@/components/site-footer";
import { PublicSiteNav } from "@/components/public-site-nav";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: Locale }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const t = await getTranslations(lang);
  return {
    title: { absolute: t("meta.contact.title") },
    description: t("meta.contact.description"),
    alternates: await getMetadataAlternates("/contact", lang),
  };
}

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-background">
      <PublicSiteNav />
      <main className="relative flex size-full min-h-[calc(100vh-5rem)] w-full items-center justify-center p-4 pt-28">
        <ContactSection />
      </main>
      <SiteFooter />
    </div>
  );
}
