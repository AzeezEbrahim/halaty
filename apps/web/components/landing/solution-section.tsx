"use client"

import * as React from "react"
import { useRef } from "react"
import { motion, useInView } from "framer-motion"
import { IconUpload } from "@tabler/icons-react"
import { QRCode } from "@workspace/ui/components/qr-code"

/**
 * Solution section — three-step storyboard (Gather → Organize → Share)
 * each rendered in a framed window-chrome card. Layout follows the
 * design at `Halaty Sections.html` but uses the existing site theme
 * tokens (no charcoal/teal/Instrument-Sans aesthetic).
 *
 * Mobile collapses the row of three frames into a stacked column with
 * down-arrows between them; the share card and upload zone stay
 * usable at small widths (single-column layout, smaller paddings).
 */
export function SolutionSection({ t }: { t: (key: string) => string }) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-80px" })

  return (
    <section ref={ref} className="relative pt-8 sm:pt-12 pb-16 sm:pb-24 px-6">
      <div className="relative max-w-6xl mx-auto">
        {/* Big ghost numeral */}
        <span className="pointer-events-none select-none absolute -top-10 end-0 text-[8rem] sm:text-[14rem] font-bold leading-none text-foreground/[0.06]">
          2
        </span>

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="relative grid gap-6 md:grid-cols-[auto_1fr] md:items-end mb-12 sm:mb-16"
        >
          <div className="flex flex-col gap-3">
            <span className="inline-flex items-center gap-2 self-start text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground border border-border rounded-full px-4 py-1.5">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              {t("landing.solution.badge")}
            </span>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-medium tracking-tight leading-[1.05]">
              {t("landing.solution.titleStart")}{" "}
              <span className="relative inline-block text-emerald-600 dark:text-emerald-400">
                <span className="absolute inset-x-0 bottom-1 h-2 bg-emerald-500/20 -z-10" />
                {t("landing.solution.titleEm")}
              </span>
            </h2>
          </div>
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl md:pb-1">
            {t("landing.solution.lede")}
          </p>
        </motion.div>

        {/* 3-step storyboard. Two-row subgrid so the stage rows share
            one height and the meta rows share a second height across
            siblings — without it, a card with a 1-line description has
            a much shorter grey footer than its 2-line neighbour. */}
        <div className="grid gap-4 sm:gap-5 md:grid-cols-3 md:grid-rows-[1fr_auto]">
          <FrameStep
            inView={isInView}
            delay={0.3}
            label={t("landing.solution.steps.gather.label")}
            title={t("landing.solution.steps.gather.title")}
            description={t("landing.solution.steps.gather.description")}
          >
            <UploadStage t={t} />
          </FrameStep>

          <FrameStep
            inView={isInView}
            delay={0.45}
            label={t("landing.solution.steps.organize.label")}
            title={t("landing.solution.steps.organize.title")}
            description={t("landing.solution.steps.organize.description")}
          >
            <CaseFileStage t={t} />
          </FrameStep>

          <FrameStep
            inView={isInView}
            delay={0.6}
            label={t("landing.solution.steps.share.label")}
            title={t("landing.solution.steps.share.title")}
            description={t("landing.solution.steps.share.description")}
          >
            <ShareStage t={t} />
          </FrameStep>
        </div>

        {/* Brand bar footer */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ delay: 0.8, duration: 0.5 }}
          className="mt-12 sm:mt-16 grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-7"
        >
          <div className="hidden sm:block h-px bg-gradient-to-r from-transparent via-border to-transparent" />
          <div className="flex flex-col items-center gap-2.5">
            <img src="/logo-black-en.svg" alt="Halaty" className="h-10 w-auto dark:hidden" />
            <img src="/logo-white-en.svg" alt="Halaty" className="h-10 w-auto hidden dark:block" />
            <p className="font-mono text-[10px] sm:text-[11px] tracking-[0.18em] uppercase text-muted-foreground/80 text-center">
              {t("landing.solution.tagline.start")}{" "}
              <span className="text-emerald-600 dark:text-emerald-400 normal-case tracking-[0.05em]">
                {t("landing.solution.tagline.em")}
              </span>
            </p>
          </div>
          <div className="hidden sm:block h-px bg-gradient-to-r from-transparent via-border to-transparent" />
        </motion.div>
      </div>
    </section>
  )
}

// ──────────────────────────────────────────────────────────────────────
// Step card — stage on top, meta footer with a soft grey tint below.
// Window-chrome header (dots / step label / step number) was dropped
// per request to keep the section calm and consistent with the
// Problem-section vignettes, which now use the same meta styling.
function FrameStep({
  inView,
  delay,
  label,
  title,
  description,
  children,
}: {
  inView: boolean
  delay: number
  label: string
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ delay, duration: 0.5 }}
      className="md:row-span-2 md:grid md:grid-rows-subgrid rounded-2xl border bg-card overflow-hidden transition-colors hover:border-foreground/20"
    >
      {/* Stage */}
      <div className="relative min-h-[220px] sm:min-h-[280px] flex items-center justify-center p-5 sm:p-6">
        {children}
      </div>

      {/* Meta footer — soft grey tint, bordered top */}
      <div className="border-t bg-muted/30 px-5 sm:px-6 py-4 sm:py-5">
        <span className="block font-mono text-[10px] tracking-[0.14em] uppercase text-muted-foreground mb-1.5">
          {label}
        </span>
        <h3 className="text-base sm:text-lg font-medium tracking-tight leading-snug mb-1.5">
          {title}
        </h3>
        <p className="text-[13px] sm:text-sm text-muted-foreground leading-relaxed">
          {description}
        </p>
      </div>
    </motion.article>
  )
}

// ──────────────────────────────────────────────────────────────────────
// Step 01: Gather — visual-only "drag & drop" demo. No real file input.
// The same component is used as a real uploader inside the dashboard
// document-upload-dialog; here on the marketing page it's purely a
// visual representation of the gather step, so we omit the input/state
// to keep the section static and lightweight.
function UploadStage({ t }: { t: (key: string) => string }) {
  return (
    <div
      aria-hidden="true"
      className="relative w-full h-full rounded-xl border-2 border-dashed border-border bg-muted/30 flex flex-col items-center justify-center gap-2.5 text-center px-4 py-6"
    >
      <IconUpload className="size-7 text-muted-foreground" />
      <div className="text-[14px] sm:text-sm font-medium text-foreground">
        {t("landing.solution.steps.gather.dragTitle")}
      </div>
      <div className="text-[12px] sm:text-[13px] text-muted-foreground">
        {t("landing.solution.steps.gather.or")}{" "}
        <span className="underline underline-offset-2 decoration-muted-foreground/60">
          {t("landing.solution.steps.gather.browse")}
        </span>
      </div>
      <div className="flex flex-wrap justify-center gap-1.5 mt-1">
        {["PDF", "PNG", "JPG", "DICOM", "MP3", "MP4"].map((ext) => (
          <span
            key={ext}
            className="font-mono text-[9px] sm:text-[10px] tracking-[0.14em] uppercase text-muted-foreground border border-border rounded-full px-2 py-0.5 bg-card"
          >
            {ext}
          </span>
        ))}
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────────────────────────────
// Step 02: Organize — case-file preview. Replaces the earlier
// logo-on-box stage with a tab-titled record card showing a fake
// patient + 3 records + share footer, mirroring the design at
// `Halaty Sections.html`.
function CaseFileStage({ t }: { t: (key: string) => string }) {
  const records: Array<{ rt: string; rn: string }> = [
    { rt: "PDF", rn: t("landing.solution.steps.organize.records.bloodPanel") },
    { rt: "DICOM", rn: t("landing.solution.steps.organize.records.brainMri") },
    { rt: "PNG", rn: t("landing.solution.steps.organize.records.xray") },
  ]
  return (
    <div className="relative w-full max-w-[320px] mx-auto rounded-xl border bg-muted/40 px-4 pt-5 pb-3.5 flex flex-col gap-3">
      {/* Tab label, sitting on the top edge */}
      <span className="absolute -top-2.5 start-4 px-2 py-0.5 rounded-md border bg-card font-mono text-[9.5px] tracking-[0.18em] uppercase text-muted-foreground">
        {t("landing.solution.steps.organize.caseTab")}
      </span>

      {/* Patient row */}
      <div className="flex items-center gap-3">
        <div className="size-9 rounded-full border bg-muted flex items-center justify-center font-medium text-sm shrink-0">
          {t("landing.solution.steps.organize.patient.avatarChar")}
        </div>
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <span className="text-[13.5px] font-medium text-foreground truncate">
            {t("landing.solution.steps.organize.patient.name")}
          </span>
          <span className="font-mono text-[9.5px] tracking-[0.1em] uppercase text-muted-foreground truncate">
            {t("landing.solution.steps.organize.patient.id")}
          </span>
        </div>
        <span className="font-mono text-[9px] tracking-[0.18em] uppercase text-muted-foreground border rounded-full px-2 py-1 shrink-0">
          {t("landing.solution.steps.organize.statusReady")}
        </span>
      </div>

      {/* Records */}
      <ul className="border-t border-border/60 pt-1">
        {records.map((r, i) => (
          <li
            key={r.rt + i}
            className="grid grid-cols-[48px_1fr] items-center gap-2.5 py-2 border-b border-dashed border-border/60 last:border-b-0 text-[12.5px] text-muted-foreground"
          >
            <span className="text-center font-mono text-[9px] tracking-[0.14em] uppercase text-muted-foreground border rounded px-1 py-0.5 bg-card/60">
              {r.rt}
            </span>
            <span className="text-foreground truncate">{r.rn}</span>
          </li>
        ))}
      </ul>

      {/* Footer */}
      <div className="flex items-center justify-between border-t pt-2 font-mono text-[10px] tracking-[0.12em] uppercase text-muted-foreground">
        <span>{t("landing.solution.steps.organize.recordsCount")}</span>
        <span className="text-foreground">
          {t("landing.solution.steps.organize.shareCta")}
        </span>
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────────────────────────────
// Step 03: Share — simplified to a big QR + the link, nothing else.
// Per request: dropped the "Dr. Khan opened your file" receipt and the
// inner link-row container. The whole card is a single clickable area
// that opens the demo report in a new tab.
function ShareStage({ t }: { t: (key: string) => string }) {
  const url = "https://halaty.org/share/demo-pkfb9b"
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={t("landing.solution.steps.share.openDemo")}
      className="group w-full max-w-[320px] mx-auto flex flex-col items-center gap-4 rounded-xl border border-emerald-500/40 bg-background p-5 transition-all hover:border-emerald-500/70 hover:shadow-md"
    >
      {/* Real QR (same component used on /dashboard/shares/[id]). It
          paints with `var(--foreground)` on `var(--background)` so it
          auto-follows light/dark theme; swapped in for the static PNG
          that left a white frame in dark mode. */}
      <div className="relative size-[160px] sm:size-[180px] overflow-hidden rounded-md">
        <QRCode value={url} size={180} className="w-full h-full" />
        <span className="absolute inset-x-0 bottom-0 py-1.5 text-center font-mono text-[9px] tracking-[0.16em] uppercase bg-zinc-900/90 text-white opacity-0 group-hover:opacity-100 transition-opacity">
          {t("landing.solution.steps.share.tapToOpen")}
        </span>
      </div>

      {/* Link */}
      <div className="font-mono text-[12px] sm:text-[13px] text-foreground text-center break-all">
        halaty.org/share/<span className="text-emerald-600 dark:text-emerald-400">demo-pkfb9b</span>
      </div>
    </a>
  )
}
