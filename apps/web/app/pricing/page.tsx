"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@workspace/ui/components/button";
import { PricingSection, type Plan, type PricingLabels } from "@workspace/ui/components/pricing-section";
import { BrandLogo } from "@/components/brand-logo";
import { SaudiRiyalIcon } from "@workspace/ui/components/icons";
import { TIER_PRICING } from "@/lib/constants/pricing";
import { useLocale } from "@/components/providers/locale-provider";
import { SiteFooter } from "@/components/site-footer";

export default function PricingPage() {
  const { t } = useLocale();

  /**
   * Pricing plans configuration.
   * Prices come from TIER_PRICING constants; features describe tier limits
   * which are enforced by the database via get_tier_limits() function.
   */
  const pricingLabels: PricingLabels = {
    popular: t("pricing.labels.popular"),
    percentOff: t("pricing.labels.percentOff"),
    free: t("pricing.labels.free"),
    perMonth: t("pricing.labels.perMonth"),
    usdApprox: t("pricing.labels.usdApprox"),
    billedYearly: t("pricing.labels.billedYearly"),
    monthly: t("pricing.labels.monthly"),
    yearly: t("pricing.labels.yearly"),
  };

  const f = "pricing.plans.features";

  const plans: Plan[] = [
    {
      name: t("pricing.tierNames.free"),
      info: t("pricing.tierDescriptions.free"),
      price: TIER_PRICING.free.pricing,
      features: [
        { text: `2 GB ${t(`${f}.storage`)}` },
        { text: `10 ${t(`${f}.documents`)}` },
        { text: `1 ${t(`${f}.medicalScans`)}` },
        { text: `1 ${t(`${f}.voiceNotes`)} · 2 ${t(`${f}.min`)}` },
        { text: t(`${f}.aiOCR`), excluded: true },
        { text: t(`${f}.aiChat`), excluded: true },
        { text: `1 ${t(`${f}.caseStudy`)} · 5 ${t(`${f}.items`)}` },
        { text: `1 ${t(`${f}.shareLink`)}` },
        { text: `1 ${t(`${f}.profile`)} (${t(`${f}.selfOnly`)})` },
      ],
      btn: {
        text: t("pricing.plans.getStarted"),
        href: "/signup",
      },
    },
    {
      name: t("pricing.tierNames.basic"),
      info: t("pricing.tierDescriptions.basic"),
      price: TIER_PRICING.basic.pricing,
      features: [
        { text: `50 GB ${t(`${f}.storage`)}` },
        { text: `500 ${t(`${f}.documents`)}` },
        { text: `50 ${t(`${f}.medicalScans`)}` },
        { text: `100 ${t(`${f}.voiceNotes`)} · 10 ${t(`${f}.min`)}` },
        { text: `${t(`${f}.aiOCR`)}: 500 ${t(`${f}.pagesMonth`)}` },
        { text: `${t(`${f}.aiChat`)}: 150 ${t(`${f}.qMonth`)}` },
        { text: `20 ${t(`${f}.caseStudies`)} · 50 ${t(`${f}.items`)}` },
        { text: `50 ${t(`${f}.shareLinks`)}` },
        { text: `1 ${t(`${f}.profile`)}` },
      ],
      highlighted: TIER_PRICING.basic.highlighted,
      btn: {
        text: t("pricing.plans.getStarted"),
        href: "/signup",
      },
    },
    {
      name: t("pricing.tierNames.family"),
      info: t("pricing.tierDescriptions.family"),
      price: TIER_PRICING.family.pricing,
      features: [
        { text: `200 GB ${t(`${f}.storage`)}` },
        { text: `5,000 ${t(`${f}.documents`)}` },
        { text: `200 ${t(`${f}.medicalScans`)}` },
        { text: `1,000 ${t(`${f}.voiceNotes`)} · 10 ${t(`${f}.min`)}` },
        { text: `${t(`${f}.aiOCR`)}: 2,000 ${t(`${f}.pagesMonth`)}` },
        { text: `${t(`${f}.aiChat`)}: 500 ${t(`${f}.qMonth`)}` },
        { text: `100 ${t(`${f}.caseStudies`)} · 150 ${t(`${f}.items`)}` },
        { text: `200 ${t(`${f}.shareLinks`)}` },
        { text: `5 ${t(`${f}.profiles`)}` },
      ],
      btn: {
        text: t("pricing.plans.getStarted"),
        href: "/signup",
      },
    },
  ];
  return (
    <div className="min-h-screen bg-background">
      {/* Navigation */}
      <nav className="fixed top-0 start-0 end-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="hover:opacity-80 transition-opacity">
            <BrandLogo height={28} />
          </Link>

          <div className="flex items-center gap-4">
            <Link href="/" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              {t("pricing.nav.home")}
            </Link>
            <Button size="sm" asChild>
              <Link href="/signup">{t("pricing.nav.getStarted")}</Link>
            </Button>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-32 pb-8 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-4xl md:text-5xl font-semibold tracking-tight mb-4"
          >
            {t("pricing.hero.title")}
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-lg text-muted-foreground"
          >
            {t("pricing.hero.description")}
          </motion.p>
        </div>
      </section>

      {/* Pricing Section */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <PricingSection
          heading=""
          plans={plans}
          labels={pricingLabels}
          className="py-8"
        />
      </motion.div>

      {/* Currency Note */}
      <div className="text-center pb-8">
        <p className="text-sm text-muted-foreground inline-flex items-center justify-center gap-1 w-full">
          {t("pricing.footer.currencyNote")}
          <SaudiRiyalIcon className="inline h-[0.85em] w-[0.85em]" strokeWidth={2.5} />
        </p>
      </div>

      <SiteFooter />
    </div>
  );
}
