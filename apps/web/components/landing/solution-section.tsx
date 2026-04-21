"use client"

import { useRef } from "react"
import { motion, useInView } from "framer-motion"
import {
  IconFileTypePdf,
  IconRadioactive,
  IconPill,
  IconReportMedical,
  IconDisc,
  IconArrowRight,
} from "@tabler/icons-react"

const FLOW_ITEMS = [
  { icon: IconFileTypePdf, label: "PDF" },
  { icon: IconReportMedical, label: "Reports" },
  { icon: IconDisc, label: "CDs" },
  { icon: IconRadioactive, label: "X-Rays" },
  { icon: IconPill, label: "Meds" },
] as const

export function SolutionSection({ t }: { t: (key: string) => string }) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-80px" })

  return (
    <section ref={ref} className="pt-8 sm:pt-12 pb-16 sm:pb-24 px-6">
      <div className="max-w-4xl mx-auto">
        {/* Heading */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="text-start mb-8 sm:mb-12 relative"
        >
          <span className="absolute end-0 -top-8 text-[8rem] sm:text-[12rem] font-bold leading-none text-foreground/[0.07] select-none pointer-events-none">2</span>
          <span className="inline-block mb-4 text-sm font-medium uppercase tracking-widest text-foreground/40 border border-border rounded-full px-5 py-2">
            {t("landing.solution.badge")}
          </span>
          <div className="flex items-center gap-3 mb-4 relative">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background text-sm font-semibold">
              2
            </div>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">
              {t("landing.solution.title")}
            </h2>
          </div>
          <p className="text-muted-foreground max-w-2xl">
            {t("landing.solution.description")}
          </p>
        </motion.div>

        {/* Flow visual: items → logo → report */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="relative"
        >
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-6 py-8 sm:py-12">

            {/* Left: scattered items */}
            <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
              {FLOW_ITEMS.map((item, i) => {
                const Icon = item.icon
                return (
                  <motion.div
                    key={item.label}
                    initial={{ opacity: 0, x: -20 }}
                    animate={isInView ? { opacity: 1, x: 0 } : {}}
                    transition={{ delay: 0.3 + i * 0.1, duration: 0.5 }}
                    className="flex flex-col items-center gap-1 rounded-xl border border-border bg-card/80 p-2 sm:p-3 shadow-sm"
                  >
                    <Icon className="size-5 sm:size-6 text-muted-foreground" />
                    <span className="text-[8px] sm:text-[10px] text-muted-foreground/60 font-medium">{item.label}</span>
                  </motion.div>
                )
              })}
            </div>

            {/* Center: arrows → logo → arrows */}
            <div className="flex items-center gap-2 sm:gap-3">
              <motion.div
                initial={{ opacity: 0, scaleX: 0 }}
                animate={isInView ? { opacity: 1, scaleX: 1 } : {}}
                transition={{ delay: 0.8, duration: 0.4 }}
                className="flex items-center gap-1 text-muted-foreground/30"
              >
                <IconArrowRight className="size-4 sm:size-5 rtl:rotate-180" />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.5 }}
                animate={isInView ? { opacity: 1, scale: 1 } : {}}
                transition={{ delay: 0.9, duration: 0.5, type: "spring", stiffness: 200, damping: 20 }}
                className="shrink-0"
              >
                <div className="size-16 sm:size-20 rounded-2xl bg-foreground flex items-center justify-center shadow-[0_0_40px_-8px_hsl(var(--foreground)/0.3)] p-2 sm:p-3">
                  <img src="/logo-white-ar.svg" alt="Halaty" className="w-full h-auto dark:hidden" />
                  <img src="/logo-black-ar.svg" alt="Halaty" className="w-full h-auto hidden dark:block" />
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scaleX: 0 }}
                animate={isInView ? { opacity: 1, scaleX: 1 } : {}}
                transition={{ delay: 1.1, duration: 0.4 }}
                className="flex items-center gap-1 text-muted-foreground/30"
              >
                <IconArrowRight className="size-4 sm:size-5 rtl:rotate-180" />
              </motion.div>
            </div>

            {/* Right: organized digital report */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={isInView ? { opacity: 1, x: 0 } : {}}
              transition={{ delay: 1.2, duration: 0.5 }}
              className="rounded-xl border border-border bg-card/80 p-3 sm:p-4 shadow-sm justify-self-start w-fit"
            >
              <div className="flex items-center gap-1.5 mb-2">
                <div className="size-2 rounded-full bg-emerald-500/60" />
                <span className="text-[9px] sm:text-[11px] font-semibold text-foreground/70">{t("landing.solution.reportLabel")}</span>
              </div>
              <div className="space-y-1.5">
                <div className="h-[2px] w-full rounded-full bg-foreground/10" />
                <div className="h-[2px] w-[75%] rounded-full bg-foreground/8" />
                <div className="h-[2px] w-[90%] rounded-full bg-foreground/10" />
                <div className="h-[2px] w-[60%] rounded-full bg-foreground/8" />
              </div>
            </motion.div>
          </div>

          {/* Caption */}
          <p className="text-center text-xs text-muted-foreground/60 mt-2">
            {t("landing.solution.caption")}
          </p>
        </motion.div>
      </div>
    </section>
  )
}
