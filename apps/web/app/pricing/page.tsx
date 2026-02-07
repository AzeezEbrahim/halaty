"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@workspace/ui/components/button";
import { PricingSection, type Plan, type PricingLabels } from "@workspace/ui/components/pricing-section";
import { IconHeart } from "@tabler/icons-react";
import { TIER_PRICING } from "@/lib/constants/pricing";
import { useLocale } from "@/components/providers/locale-provider";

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

  const plans: Plan[] = [
    {
      name: t("pricing.tierNames.free"),
      info: t("pricing.tierDescriptions.free"),
      price: TIER_PRICING.free.pricing,
      features: [
        { text: `1 ${t("pricing.plans.features.profile")}` },
        { text: `10 ${t("pricing.plans.features.records")}`, tooltip: t("pricing.plans.features.recordsTooltip").replace("{count}", "10") },
        { text: `100MB ${t("pricing.plans.features.storage")}` },
        { text: `1 ${t("pricing.plans.features.caseStudy")} (2 ${t("pricing.plans.features.caseStudyRecords")})`, tooltip: t("pricing.plans.features.caseStudyTooltip").replace("{count}", "2") },
        { text: `5 ${t("pricing.plans.features.aiCredits")}`, tooltip: t("pricing.plans.features.aiCreditsTooltip") },
        { text: `1 ${t("pricing.plans.features.share")}`, tooltip: t("pricing.plans.features.shareTooltip") },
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
        { text: `1 ${t("pricing.plans.features.profile")}` },
        { text: `100 ${t("pricing.plans.features.records")}`, tooltip: t("pricing.plans.features.recordsTooltip").replace("{count}", "100") },
        { text: `10GB ${t("pricing.plans.features.storage")}` },
        { text: `10 ${t("pricing.plans.features.caseStudies")}`, tooltip: t("pricing.plans.features.caseStudyTooltip").replace("{count}", "10") },
        { text: `50 ${t("pricing.plans.features.aiCredits")}`, tooltip: t("pricing.plans.features.aiCreditsTooltip") },
        { text: t("pricing.plans.features.shareVia"), tooltip: t("pricing.plans.features.shareViaTooltip") },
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
        { text: t("pricing.plans.features.allBasicFeatures") },
        { text: t("pricing.plans.features.familyMembers").replace("{count}", "6"), tooltip: t("pricing.plans.features.familyMembersTooltip").replace("{count}", "5") },
        { text: `50GB ${t("pricing.plans.features.storage")}` },
        { text: `200 ${t("pricing.plans.features.aiCredits")}`, tooltip: t("pricing.plans.features.aiCreditsTooltip") },
        { text: t("pricing.plans.features.multiDashboards"), tooltip: t("pricing.plans.features.multiDashboardsTooltip") },
        { text: t("pricing.plans.features.extendedShare"), tooltip: t("pricing.plans.features.extendedShareTooltip") },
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
          <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
            <div className="size-8 rounded-lg bg-foreground flex items-center justify-center">
              <IconHeart className="size-4 text-background" />
            </div>
            <span className="text-lg font-semibold tracking-tight">Halaty</span>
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
        <p className="text-sm text-muted-foreground">
          {t("pricing.footer.currencyNote")}
        </p>
      </div>

      {/* Footer */}
      <footer className="border-t border-border py-8 px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="size-6 rounded bg-foreground flex items-center justify-center">
              <IconHeart className="size-3 text-background" />
            </div>
            <span className="text-sm font-medium">Halaty</span>
          </div>

          <div className="flex items-center gap-6 text-sm text-muted-foreground">
            <Link href="/privacy" className="hover:text-foreground transition-colors">{t("pricing.footer.privacy")}</Link>
            <Link href="/terms" className="hover:text-foreground transition-colors">{t("pricing.footer.terms")}</Link>
            <Link href="/contact" className="hover:text-foreground transition-colors">{t("pricing.footer.contact")}</Link>
          </div>

          <p className="text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} Halaty
          </p>
        </div>
      </footer>
    </div>
  );
}
