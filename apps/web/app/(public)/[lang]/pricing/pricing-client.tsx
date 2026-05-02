"use client";

import { motion } from "framer-motion";
import { PricingSection, type Plan, type PricingLabels } from "@workspace/ui/components/pricing-section";
import { SaudiRiyalIcon } from "@workspace/ui/components/icons";
import { TIER_PRICING } from "@/lib/constants/pricing";
import { usePlanPricing } from "@/lib/hooks/use-plan-pricing";
import { useLocale } from "@/components/providers/locale-provider";
import { SiteFooter } from "@/components/site-footer";
import { PublicSiteNav } from "@/components/public-site-nav";

export default function PricingPage() {
  const { t, locale } = useLocale();
  const { getPrice } = usePlanPricing();

  // Get dynamic prices from Whop, fallback to static
  const basicPrice = getPrice("basic", "monthly");
  const familyPrice = getPrice("family", "monthly");
  const basicYearly = getPrice("basic", "yearly");
  const familyYearly = getPrice("family", "yearly");

  const dynamicPricing = {
    basic: {
      monthly: basicPrice?.renewalPrice ?? TIER_PRICING.basic.pricing.monthly,
      yearly: basicYearly?.renewalPrice ?? TIER_PRICING.basic.pricing.yearly,
    },
    family: {
      monthly: familyPrice?.renewalPrice ?? TIER_PRICING.family.pricing.monthly,
      yearly: familyYearly?.renewalPrice ?? TIER_PRICING.family.pricing.yearly,
    },
  };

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
        { text: `500 MB ${t(`${f}.storage`)}` },
        { text: `10 ${t(`${f}.documents`)}` },
        { text: `1 ${t(`${f}.medicalScans`)}` },
        { text: `3 ${t(`${f}.voiceNotes`)} · 2 ${t(`${f}.min`)}` },
        { text: t(`${f}.aiOCR`), excluded: true },
        { text: t(`${f}.aiChat`), excluded: true },
        { text: t(`${f}.aiVoiceChat`), excluded: true },
        { text: `1 ${t(`${f}.caseStudy`)} · 5 ${t(`${f}.items`)}` },
        { text: `1 ${t(`${f}.shareLink`)}` },
        { text: `1 ${t(`${f}.profile`)}` },
      ],
      btn: {
        text: t("pricing.plans.getStarted"),
        href: "/signup",
      },
    },
    {
      name: t("pricing.tierNames.basic"),
      info: t("pricing.tierDescriptions.basic"),
      price: dynamicPricing.basic,
      features: [
        { text: `50 GB ${t(`${f}.storage`)}` },
        { text: `500 ${t(`${f}.documents`)}` },
        { text: `50 ${t(`${f}.medicalScans`)}` },
        { text: `100 ${t(`${f}.voiceNotes`)} · 30 ${t(`${f}.min`)}` },
        { text: `${t(`${f}.aiOCR`)}: 500 ${t(`${f}.pagesMonth`)}` },
        { text: `300 ${t(`${f}.aiCredits`)}` },
        { text: t(`${f}.aiVoiceChat`), excluded: true },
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
      price: dynamicPricing.family,
      features: [
        { text: `200 GB ${t(`${f}.storage`)}` },
        { text: `5,000 ${t(`${f}.documents`)}` },
        { text: `200 ${t(`${f}.medicalScans`)}` },
        { text: `500 ${t(`${f}.voiceNotes`)} · 60 ${t(`${f}.min`)}` },
        { text: `${t(`${f}.aiOCR`)}: 2,000 ${t(`${f}.pagesMonth`)}` },
        { text: `1,000 ${t(`${f}.aiCredits`)}` },
        { text: t(`${f}.aiVoiceChat`) },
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
      <PublicSiteNav />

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
          locale={locale === "ar" ? "ar" : "en"}
          className="py-8"
        />
      </motion.div>

      {/* Currency Note — riyal note only makes sense for Arabic UI; English
          users see USD-converted prices and don't need the SAR caveat. */}
      {locale === "ar" && (
        <div className="text-center pb-8">
          <p className="text-sm text-muted-foreground inline-flex items-center justify-center gap-1 w-full">
            {t("pricing.footer.currencyNote")}
            <SaudiRiyalIcon className="inline h-[0.85em] w-[0.85em]" strokeWidth={2.5} />
          </p>
        </div>
      )}

      <SiteFooter />
    </div>
  );
}
