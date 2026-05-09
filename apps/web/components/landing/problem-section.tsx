"use client"

import { useRef } from "react"
import { motion, useInView } from "framer-motion"

/**
 * Problem section — three vignette cards illustrating the core pain
 * points: repeating your story, records that can't travel, and a
 * mess of formats. Layout follows the design at
 * `Halaty Sections.html` but uses the existing site theme tokens
 * (no charcoal/teal/Instrument-Sans aesthetic).
 *
 * Mobile collapses the 3-col grid to a single column; the per-card
 * "stage" art also scales down so each card stays readable.
 */
export function ProblemSection({ t }: { t: (key: string) => string }) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-80px" })

  return (
    <section ref={ref} className="relative pt-16 sm:pt-24 pb-8 sm:pb-12 px-6">
      <div className="relative max-w-6xl mx-auto">
        {/* Big ghost numeral, behind everything */}
        <span className="pointer-events-none select-none absolute -top-10 start-0 text-[8rem] sm:text-[14rem] font-bold leading-none text-foreground/[0.06]">
          1
        </span>

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="relative max-w-3xl mb-12 sm:mb-16"
        >
          <span className="inline-flex items-center gap-2 mb-5 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground border border-border rounded-full px-4 py-1.5">
            <span className="size-1.5 rounded-full bg-destructive/70" />
            {t("landing.problem.badge")}
          </span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-medium tracking-tight leading-[1.05]">
            {t("landing.problem.titleStart")}{" "}
            <span className="relative inline-block text-emerald-600 dark:text-emerald-400">
              <span className="absolute inset-x-0 bottom-1 h-2 bg-emerald-500/20 -z-10" />
              {t("landing.problem.titleEm")}
            </span>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl">
            {t("landing.problem.lede")}
          </p>
        </motion.div>

        {/* Three vignette cards. Two-row subgrid so all three stages
            share one row-height and all three meta footers share
            another — without it, a card with a 1-line description has
            a much shorter grey footer than its 2-line neighbour. */}
        <div className="grid grid-cols-1 md:grid-cols-3 md:grid-rows-[1fr_auto] gap-4 sm:gap-5">
          {/* Scene 1: Same story, every visit */}
          <Vignette
            inView={isInView}
            delay={0.3}
            label={t("landing.problem.scenes.repeat.label")}
            title={t("landing.problem.scenes.repeat.title")}
            description={t("landing.problem.scenes.repeat.description")}
            stage={
              <div className="absolute inset-0 p-5 sm:p-6">
                {[
                  { who: t("landing.problem.scenes.repeat.who1"), text: t("landing.problem.scenes.repeat.q1"), top: "8%", start: "8%", opacity: 1 },
                  { who: t("landing.problem.scenes.repeat.who2"), text: t("landing.problem.scenes.repeat.q2"), top: "30%", start: "18%", opacity: 0.85 },
                  { who: t("landing.problem.scenes.repeat.who3"), text: t("landing.problem.scenes.repeat.q3"), top: "52%", start: "10%", opacity: 0.7 },
                  { who: t("landing.problem.scenes.repeat.who4"), text: t("landing.problem.scenes.repeat.q4"), top: "74%", start: "22%", opacity: 0.55 },
                ].map((b, i) => (
                  <div
                    key={i}
                    className="absolute flex items-center gap-2 max-w-[78%] rounded-2xl rounded-bl-sm border border-border bg-card px-3 py-2 shadow-sm"
                    style={{ top: b.top, insetInlineStart: b.start, opacity: b.opacity }}
                  >
                    <span className="font-mono text-[9px] sm:text-[10px] tracking-[0.08em] text-muted-foreground/70 shrink-0">
                      {b.who}
                    </span>
                    <span className="text-[12px] sm:text-[13px] text-muted-foreground truncate">
                      {b.text}
                    </span>
                  </div>
                ))}
              </div>
            }
          />

          {/* Scene 2: Records can't travel */}
          <Vignette
            inView={isInView}
            delay={0.4}
            label={t("landing.problem.scenes.border.label")}
            title={t("landing.problem.scenes.border.title")}
            description={t("landing.problem.scenes.border.description")}
            stage={
              <div className="absolute inset-0">
                {/* Subtle grid */}
                <div
                  className="absolute inset-0 opacity-40"
                  style={{
                    backgroundImage:
                      "linear-gradient(hsl(var(--border)/0.5) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)/0.5) 1px, transparent 1px)",
                    backgroundSize: "26px 26px",
                    maskImage: "radial-gradient(70% 70% at 50% 60%, black, transparent 100%)",
                  }}
                />
                {/* Paper doc on the left */}
                <div className="absolute top-[28%] start-[12%] w-[60px] h-[78px] sm:w-[72px] sm:h-[90px] -rotate-[8deg] rounded-md border border-border bg-card shadow-md p-2.5">
                  <div className="h-1.5 w-full rounded bg-muted mb-2" />
                  <div className="h-1 w-3/4 rounded bg-muted mb-1.5" />
                  <div className="h-1 w-3/4 rounded bg-muted mb-1.5" />
                  <div className="h-1 w-2/3 rounded bg-muted" />
                </div>
                {/* Dashed wall in the middle */}
                <div
                  className="absolute top-6 bottom-6 start-1/2 w-[2px] -translate-x-1/2"
                  style={{
                    background:
                      "repeating-linear-gradient(180deg, hsl(var(--destructive)) 0 8px, transparent 8px 16px)",
                    opacity: 0.85,
                  }}
                />
                {/* Plane on the right */}
                <div className="absolute top-[18%] end-[10%] -rotate-[8deg] text-foreground/80">
                  <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className="sm:w-16 sm:h-16">
                    <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1L15 22v-1.5L13 19v-5.5z" />
                  </svg>
                </div>
                {/* CAN'T SEND stamp — pinned to the visual center of
                    the stage with `max-w` so longer Arabic copy wraps
                    cleanly inside the card instead of clipping past
                    the rounded-2xl border. Letter-spacing dropped for
                    Arabic readability; sans-serif works better than
                    mono for short multi-language stamps. */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-[10deg] z-10 max-w-[80%] border-2 border-destructive text-destructive text-[10px] sm:text-[12px] font-semibold leading-tight uppercase px-3 py-1.5 rounded-md bg-destructive/10 text-center">
                  {t("landing.problem.scenes.border.stamp")}
                </div>
              </div>
            }
          />

          {/* Scene 3: Format mess */}
          <Vignette
            inView={isInView}
            delay={0.5}
            label={t("landing.problem.scenes.mess.label")}
            title={t("landing.problem.scenes.mess.title")}
            description={t("landing.problem.scenes.mess.description")}
            stage={
              <div className="absolute inset-0 p-5 sm:p-6">
                {/* Squiggle background */}
                <svg className="absolute inset-0 text-border opacity-50 pointer-events-none" viewBox="0 0 320 380" preserveAspectRatio="none">
                  <path d="M30,40 Q100,20 160,80 T300,60 M20,140 Q120,180 220,120 T310,200 M40,260 Q140,220 240,300 T300,340" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 6" />
                </svg>
                {[
                  { lab: "PDF",   x: "8%",  y: "12%", rot: -7,  opacity: 1,    icon: <FileIcon /> },
                  { lab: "CD",    x: "44%", y: "4%",  rot: 4,   opacity: 1,    icon: <CdIcon /> },
                  { lab: "PAPER", x: "64%", y: "16%", rot: -3,  opacity: 1,    icon: <PaperIcon /> },
                  { lab: "FAX",   x: "16%", y: "52%", rot: 6,   opacity: 1,    icon: <FaxIcon /> },
                  { lab: "JPG",   x: "50%", y: "56%", rot: -9,  opacity: 1,    icon: <ImageIcon /> },
                  { lab: "DICOM", x: "70%", y: "50%", rot: 3,   opacity: 0.7,  icon: <DicomIcon /> },
                ].map((c) => (
                  <div
                    key={c.lab}
                    className="absolute size-[68px] sm:size-20 rounded-xl border border-border bg-card flex flex-col items-center justify-center gap-1.5 shadow-md"
                    style={{ top: c.y, insetInlineStart: c.x, transform: `rotate(${c.rot}deg)`, opacity: c.opacity }}
                  >
                    <span className="text-muted-foreground">{c.icon}</span>
                    <span className="font-mono text-[9px] sm:text-[10px] tracking-[0.06em] text-muted-foreground">
                      {c.lab}
                    </span>
                  </div>
                ))}
              </div>
            }
          />
        </div>
      </div>
    </section>
  )
}

// ──────────────────────────────────────────────────────────────────────
// Vignette — shared card scaffold: stage area on top, meta below.
// Encapsulates the framer-motion entrance + hover so the three scenes
// stay visually consistent without duplication.
function Vignette({
  inView,
  delay,
  label,
  title,
  description,
  stage,
}: {
  inView: boolean
  delay: number
  label: string
  title: string
  description: string
  stage: React.ReactNode
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ delay, duration: 0.5 }}
      className="group md:row-span-2 md:grid md:grid-rows-subgrid rounded-2xl border bg-card overflow-hidden transition-colors hover:border-foreground/20"
    >
      <div className="relative aspect-[4/3] sm:aspect-[5/4] overflow-hidden">
        {stage}
      </div>
      {/* Meta footer — same grey-tinted styling the Solution step cards
          use, so the two sections look like one family of cards. */}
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
// Inline icons for the format-mess vignette. Kept as plain SVG so they
// drop into the absolutely-positioned chip layout without prop wiring.
const ICON = "size-5 sm:size-6"
const ICON_ATTRS = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.3,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  viewBox: "0 0 24 24",
}
const FileIcon = () => (
  <svg className={ICON} {...ICON_ATTRS}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5" />
  </svg>
)
const CdIcon = () => (
  <svg className={ICON} {...ICON_ATTRS}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="2.5" />
  </svg>
)
const PaperIcon = () => (
  <svg className={ICON} {...ICON_ATTRS}>
    <path d="M5 4h14v16H5z" />
    <path d="M9 8h6M9 12h6M9 16h4" />
  </svg>
)
const FaxIcon = () => (
  <svg className={ICON} {...ICON_ATTRS}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 3v5l4 4" />
  </svg>
)
const ImageIcon = () => (
  <svg className={ICON} {...ICON_ATTRS}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="8.5" cy="10.5" r="1.5" />
    <path d="m21 17-5-5L5 19" />
  </svg>
)
const DicomIcon = () => (
  <svg className={ICON} {...ICON_ATTRS}>
    <path d="M4 4h16v6H4z" />
    <path d="M4 14h16v6H4z" />
    <circle cx="8" cy="7" r="0.6" fill="currentColor" />
    <circle cx="8" cy="17" r="0.6" fill="currentColor" />
  </svg>
)
