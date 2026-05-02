"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Badge } from "@workspace/ui/components/badge";
import { SiteFooter } from "@/components/site-footer";
import { useLocale } from "@/components/providers/locale-provider";
import { PublicSiteNav } from "@/components/public-site-nav";
import { localizedHref } from "@/lib/i18n/routing";
import type { LegalDocument, LocalizedText } from "@/lib/legal-content";
import {
  IconArrowUpRight,
  IconFileDescription,
  IconShieldLock,
  IconScale,
} from "@tabler/icons-react";

function pick(locale: "en" | "ar", value: LocalizedText) {
  return locale === "ar" ? value.ar : value.en;
}

function getAccentIcon(slug: LegalDocument["slug"]) {
  if (slug === "privacy") {
    return IconShieldLock;
  }

  return IconScale;
}

export function LegalDocumentPage({ document }: { document: LegalDocument }) {
  const { locale } = useLocale();
  const AccentIcon = getAccentIcon(document.slug);

  const title = pick(locale, document.title);
  const summary = pick(locale, document.summary);
  const badge = pick(locale, document.badge);
  const lastUpdated = pick(locale, document.lastUpdated);
  const highlightLabel = pick(locale, document.highlightLabel);
  const relatedLabel = pick(locale, document.relatedLabel);
  const contactLabel = pick(locale, document.contactLabel);
  const contactText = pick(locale, document.contactText);

  return (
    <div className="min-h-screen bg-background">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.16),transparent_42%),radial-gradient(circle_at_18%_20%,rgba(14,165,233,0.12),transparent_28%),radial-gradient(circle_at_80%_16%,rgba(245,158,11,0.12),transparent_24%)]" />

      <PublicSiteNav />

      <section className="relative px-6 pb-8 pt-20">
        <div className="mx-auto max-w-6xl">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]"
          >
            <div className="space-y-6">
              <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs font-medium">
                {badge}
              </Badge>

              <div className="space-y-4">
                <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-700 shadow-sm dark:text-emerald-300">
                  <AccentIcon className="h-7 w-7" strokeWidth={1.8} />
                </div>
                <h1 className="max-w-3xl text-4xl font-semibold tracking-tight md:text-5xl">
                  {title}
                </h1>
                <p className="max-w-3xl text-base leading-7 text-muted-foreground md:text-lg">
                  {summary}
                </p>
              </div>

              <div className="inline-flex rounded-full border border-border bg-card/80 px-4 py-2 text-sm text-muted-foreground shadow-sm">
                <IconFileDescription className="me-2 h-4 w-4 shrink-0" />
                <span>{lastUpdated}</span>
              </div>
            </div>

            <Card className="border-border/70 bg-card/80 shadow-xl shadow-black/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {highlightLabel}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {document.highlights.map((item, index) => (
                  <div key={index} className="rounded-2xl border border-border/70 bg-background/60 p-4">
                    <p className="text-sm leading-6">{pick(locale, item)}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </section>

      <section className="px-6 pb-16">
        <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
          <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <Card className="border-border/70 bg-card/80 shadow-lg shadow-black/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {locale === "ar" ? "في هذه الصفحة" : "On this page"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {document.sections.map((section) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    className="block text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {pick(locale, section.title)}
                  </a>
                ))}
              </CardContent>
            </Card>

            <Card className="border-border/70 bg-card/80 shadow-lg shadow-black/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {relatedLabel}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {document.relatedLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={localizedHref(locale, link.href)}
                    className="group block rounded-2xl border border-border/70 bg-background/60 p-4 transition-colors hover:border-foreground/20"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium">{pick(locale, link.label)}</span>
                      <IconArrowUpRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </div>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      {pick(locale, link.description)}
                    </p>
                  </Link>
                ))}
              </CardContent>
            </Card>

            <Card className="border-emerald-500/20 bg-emerald-500/5 shadow-lg shadow-emerald-500/5">
              <CardContent className="space-y-3 pt-6">
                <h2 className="text-sm font-medium">{contactLabel}</h2>
                <p className="text-sm leading-6 text-muted-foreground" dir="ltr">
                  {contactText}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" asChild>
                    <Link href={localizedHref(locale, "/contact")}>
                      {locale === "ar" ? "تواصل معنا" : "Contact us"}
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="space-y-5"
          >
            {document.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-28 rounded-[28px] border border-border/70 bg-card/80 p-6 shadow-lg shadow-black/5 md:p-8"
              >
                <h2 className="text-2xl font-semibold tracking-tight">
                  {pick(locale, section.title)}
                </h2>

                {section.paragraphs && (
                  <div className="mt-4 space-y-4">
                    {section.paragraphs.map((paragraph, index) => (
                      <p key={index} className="text-sm leading-7 text-muted-foreground md:text-[15px]">
                        {pick(locale, paragraph)}
                      </p>
                    ))}
                  </div>
                )}

                {section.bullets && (
                  <ul className="mt-4 space-y-3">
                    {section.bullets.map((bullet, index) => (
                      <li
                        key={index}
                        className="flex gap-3 rounded-2xl border border-border/60 bg-background/50 px-4 py-3"
                      >
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                        <span className="text-sm leading-6 text-muted-foreground">
                          {pick(locale, bullet)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {section.note && (
                  <div className="mt-5 rounded-2xl border border-amber-500/20 bg-amber-500/8 px-4 py-3 text-sm leading-6 text-amber-800 dark:text-amber-300">
                    {pick(locale, section.note)}
                  </div>
                )}
              </section>
            ))}
          </motion.div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
