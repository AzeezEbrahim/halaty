"use client";

import Link from "next/link";
import { IconBrandGithub } from "@tabler/icons-react";
import { motion } from "framer-motion";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { BrandLogo } from "@/components/brand-logo";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { useLocale } from "@/components/providers/locale-provider";
import { usePublicCta } from "@/lib/hooks/use-public-cta";
import { isDemoMode } from "@/lib/constants/demo";
import { NEW_TAB, SHOW_PRICING, SOURCE_URL } from "@/lib/constants/site";
import { localizedHref } from "@/lib/i18n/routing";

interface PublicSiteNavProps {
  ctaHref?: string;
  isAuthenticated?: boolean;
  transparentUntilScrolled?: boolean;
  isScrolled?: boolean;
}

export function PublicSiteNav({
  ctaHref,
  isAuthenticated,
  transparentUntilScrolled = false,
  isScrolled = true,
}: PublicSiteNavProps) {
  const { t, locale } = useLocale();
  const shouldResolveAuthState =
    ctaHref === undefined || isAuthenticated === undefined;
  const publicCta = usePublicCta(shouldResolveAuthState);

  const isTransparent = transparentUntilScrolled && !isScrolled;
  const resolvedIsAuthenticated = isAuthenticated ?? publicCta.isAuthenticated;
  const resolvedCtaHref = ctaHref ?? publicCta.ctaHref;
  const ctaLabel = resolvedIsAuthenticated
    ? t("nav.dashboard")
    : t(isDemoMode() ? "demo.nav" : "landing.nav.getStarted");

  return (
    <motion.nav
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className={cn(
        "fixed top-0 left-0 right-0 z-40 transition-all duration-300",
        isTransparent
          ? "bg-transparent"
          : "border-b border-border/40 bg-background/60 backdrop-blur-xl"
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6 sm:py-4">
        <motion.div whileHover={{ scale: 1.02 }}>
          <Link href={localizedHref(locale, "/")} className="block">
            <BrandLogo height={24} className="sm:h-7" />
          </Link>
        </motion.div>

        <div className="flex items-center gap-1.5 sm:gap-4">
          {SHOW_PRICING && (
            <Link
              href={localizedHref(locale, "/pricing")}
              className="hidden text-sm text-muted-foreground transition-colors hover:text-foreground sm:inline"
            >
              {t("landing.nav.pricing")}
            </Link>
          )}
          <Link
            href={localizedHref(locale, "/contact")}
            {...NEW_TAB}
            className="hidden text-sm text-muted-foreground transition-colors hover:text-foreground sm:inline"
          >
            {t("landing.footer.commercial")}
          </Link>
          <Button variant="outline" size="sm" className="h-8 px-2 sm:px-3" asChild>
            <a href={SOURCE_URL} {...NEW_TAB} aria-label="Halaty on GitHub">
              <IconBrandGithub className="size-4" />
              <span className="hidden sm:inline">GitHub</span>
            </a>
          </Button>
          <LanguageSwitcher />
          <ThemeToggle />
          <Button size="sm" className="h-8 px-2.5 text-xs sm:px-3 sm:text-sm" asChild>
            <Link href={resolvedCtaHref} {...(resolvedCtaHref === "/demo" && NEW_TAB)}>
              {ctaLabel}
            </Link>
          </Button>
        </div>
      </div>
    </motion.nav>
  );
}
