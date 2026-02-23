import Image from "next/image"
import Link from "next/link"
import { BrandLogo } from "@/components/brand-logo"
import { useLocale } from "@/components/providers/locale-provider"

export function SiteFooter() {
  const { t } = useLocale()

  return (
    <footer className="relative">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-muted/30 pointer-events-none" />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-8 sm:gap-12">
          {/* Brand */}
          <div className="flex flex-col gap-3">
            <Link href="/" className="group transition-transform group-hover:scale-[1.02]">
              <BrandLogo height={24} />
            </Link>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-[260px] leading-relaxed">
              {t("landing.footer.tagline")}
            </p>
          </div>

          {/* Links */}
          <nav className="flex gap-10 sm:gap-16">
            <div className="flex flex-col gap-2.5">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground/60">{t("landing.footer.product")}</span>
              <div className="flex flex-col gap-2">
                <Link href="/pricing" className="text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {t("landing.nav.pricing")}
                </Link>
                <Link href="/blog" className="text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {t("landing.footer.blog")}
                </Link>
              </div>
            </div>
            <div className="flex flex-col gap-2.5">
              <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground/60">{t("landing.footer.legal")}</span>
              <div className="flex flex-col gap-2">
                <Link href="/privacy" className="text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {t("landing.footer.privacy")}
                </Link>
                <Link href="/terms" className="text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {t("landing.footer.terms")}
                </Link>
              </div>
            </div>
          </nav>
        </div>

        <div className="my-8 sm:my-10 h-px bg-gradient-to-r from-transparent via-border/50 to-transparent" />

        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <a
              href="https://x.com/azeeez_ebrahim"
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <span>{t("landing.footer.builtBy")}</span>
              <span className="font-medium text-foreground">@azeeez_ebrahim</span>
              <svg
                className="size-3.5 opacity-60 group-hover:opacity-100 transition-opacity"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </a>
            <p className="text-[10px] sm:text-xs text-muted-foreground/60">
              &copy; {new Date().getFullYear()} Halaty. {t("landing.footer.allRights")}
            </p>
          </div>

          {/* Saudi Made badge */}
          <Image
            src="/saudi-made-black.svg"
            alt="Saudi Made"
            width={80}
            height={27}
            className="dark:hidden opacity-50 hover:opacity-80 transition-opacity"
          />
          <Image
            src="/saudi-made-white.svg"
            alt="Saudi Made"
            width={80}
            height={27}
            className="hidden dark:block opacity-50 hover:opacity-80 transition-opacity"
          />
        </div>
      </div>
    </footer>
  )
}
