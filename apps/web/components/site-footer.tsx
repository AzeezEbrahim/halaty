import Link from "next/link"
import { BrandLogo } from "@/components/brand-logo"
import { useLocale } from "@/components/providers/locale-provider"

export function SiteFooter() {
  const { t } = useLocale()

  return (
    <footer className="relative border-t border-border">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-muted/30 to-muted/50 pointer-events-none" />

      <div className="relative max-w-6xl mx-auto px-6 py-16">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-12">
          {/* Brand */}
          <div className="flex flex-col gap-4">
            <Link href="/" className="group transition-transform group-hover:scale-[1.02]">
              <BrandLogo height={28} />
            </Link>
            <p className="text-sm text-muted-foreground max-w-[260px] leading-relaxed">
              {t("landing.footer.tagline")}
            </p>
          </div>

          {/* Links */}
          <nav className="flex gap-12 md:gap-16">
            <div className="flex flex-col gap-3">
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground/60">{t("landing.footer.product")}</span>
              <div className="flex flex-col gap-2.5">
                <Link href="/pricing" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {t("landing.nav.pricing")}
                </Link>
                <Link href="/blog" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {t("landing.footer.blog")}
                </Link>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground/60">{t("landing.footer.legal")}</span>
              <div className="flex flex-col gap-2.5">
                <Link href="/privacy" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {t("landing.footer.privacy")}
                </Link>
                <Link href="/terms" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {t("landing.footer.terms")}
                </Link>
              </div>
            </div>
          </nav>
        </div>

        <div className="my-10 h-px bg-border" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground order-2 sm:order-1">
            &copy; {new Date().getFullYear()} Halaty. {t("landing.footer.allRights")}
          </p>

          <div className="flex items-center gap-6 order-1 sm:order-2">
            <a
              href="https://x.com/azeeez_ebrahim"
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <span>{t("landing.footer.builtBy")}</span>
              <span className="font-medium text-foreground">@azeeez_ebrahim</span>
              <svg
                className="size-4 opacity-60 group-hover:opacity-100 transition-opacity"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
