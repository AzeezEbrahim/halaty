"use client"

import { useRef } from "react"
import { motion, useInView } from "framer-motion"
import {
  IconUserSearch,
  IconPlaneDeparture,
  IconWorldShare,
  IconRepeat,
  IconFolders,
} from "@tabler/icons-react"

const PROBLEM_CARDS = [
  { icon: IconUserSearch, key: "switchDoctor" },
  { icon: IconPlaneDeparture, key: "travelAbroad" },
  { icon: IconWorldShare, key: "shareRemotely" },
  { icon: IconRepeat, key: "repeatStory" },
  { icon: IconFolders, key: "tooManyRecords" },
] as const

export function ProblemSection({ t }: { t: (key: string) => string }) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-80px" })

  return (
    <section ref={ref} className="pt-16 sm:pt-24 pb-8 sm:pb-12 px-6">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="text-end mb-10 sm:mb-14 relative"
        >
          <span className="absolute start-0 -top-8 text-[8rem] sm:text-[12rem] font-bold leading-none text-foreground/[0.07] select-none pointer-events-none">1</span>
          <span className="inline-block mb-4 text-sm font-medium uppercase tracking-widest text-foreground/40 border border-border rounded-full px-5 py-2">
            {t("landing.problem.badge")}
          </span>
          <div className="flex items-center justify-end gap-3 mb-3 relative">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">
              {t("landing.problem.title")}
            </h2>
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background text-sm font-semibold">
              1
            </div>
          </div>
          <p className="text-muted-foreground">
            {t("landing.problem.subtitle")}
          </p>
        </motion.div>

        {/* Pain Point Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {PROBLEM_CARDS.map((card, i) => {
            const Icon = card.icon
            return (
              <motion.div
                key={card.key}
                initial={{ opacity: 0, y: 16 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ delay: 0.3 + i * 0.1, duration: 0.5 }}
                className={`flex items-start gap-4 rounded-2xl border bg-background p-5${i === PROBLEM_CARDS.length - 1 ? " sm:col-span-2 sm:max-w-[calc(50%-6px)] sm:mx-auto" : ""}`}
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
                  <Icon className="size-5 text-muted-foreground" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold mb-1">
                    {t(`landing.problem.${card.key}.title`)}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {t(`landing.problem.${card.key}.description`)}
                  </p>
                </div>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
