"use client"

import Link from "next/link"
import { IconBrandGithub, IconCoffee } from "@tabler/icons-react"
import { BrandLogo } from "@/components/brand-logo"
import { useLocale } from "@/components/providers/locale-provider"
import { SHOW_PRICING, SOURCE_URL, SPONSOR_URL } from "@/lib/constants/site"
import { localizedHref } from "@/lib/i18n/routing"
import { SUPPORT_EMAIL } from "@/lib/legal-content"

const COMMERCIAL_HREF = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Commercial use of Halaty")}`

export function SiteFooter() {
  const { t, locale } = useLocale()

  return (
    <footer className="relative">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-muted/30 pointer-events-none" />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-8 sm:gap-12">
          {/* Brand */}
          <div className="flex flex-col gap-3">
            <Link href={localizedHref(locale, "/")} className="group transition-transform group-hover:scale-[1.02]">
              <BrandLogo height={24} />
            </Link>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-[260px] leading-relaxed">
              {t("landing.footer.tagline")}
            </p>
          </div>

          {/* Links */}
          <nav className="flex flex-wrap items-center gap-4 sm:gap-6">
            {SHOW_PRICING && (
              <Link href={localizedHref(locale, "/pricing")} className="text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
                {t("landing.nav.pricing")}
              </Link>
            )}
            <Link href={localizedHref(locale, "/contact")} className="text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
              {t("landing.footer.contact")}
            </Link>
            <a href={COMMERCIAL_HREF} className="text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
              {t("landing.footer.commercial")}
            </a>
            <span className="text-border hidden sm:inline">|</span>
            <Link href={localizedHref(locale, "/privacy")} className="text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
              {t("landing.footer.privacy")}
            </Link>
            <Link href={localizedHref(locale, "/terms")} className="text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
              {t("landing.footer.terms")}
            </Link>
          </nav>
        </div>

        <div className="my-8 sm:my-10 h-px bg-gradient-to-r from-transparent via-border/50 to-transparent" />

        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <p className="text-xs text-muted-foreground">
            &copy; {new Date().getFullYear()} Halaty. {t("landing.footer.openSource")}
          </p>
          <div className="flex items-center gap-5">
            <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
              <IconBrandGithub className="size-4" />
              GitHub
            </a>
            <a href={SPONSOR_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
              <IconCoffee className="size-4" />
              {t("landing.footer.coffee")}
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
