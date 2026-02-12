"use client"

import { useEffect, useRef, useState, Suspense } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import Link from "next/link"
import { motion, AnimatePresence, useScroll, useSpring, useInView, useTransform, useMotionValueEvent } from "framer-motion"
import { Button } from "@workspace/ui/components/button"
import { createBrowserClient } from "@workspace/supabase/client"
import {
  IconArrowRight,
  IconHeart,
  IconUpload,
  IconSparkles,
  IconFileText,
  IconPhoto,
  IconFileTypePdf,
  IconHeartbeat,
  IconRadioactive,
  IconReportMedical,
  IconShare2,
  IconQrcode,
  IconWorld,
  IconChartBar,
  IconUsers,
  IconLink,
  IconCheck,

  IconExternalLink,
  IconZoomIn,
  IconZoomOut,
  IconAdjustments,
  IconGridDots,
  IconFlask,
  IconMicrophone,
  IconPlayerPlayFilled,
  IconPlayerPauseFilled,
  IconUser,
  IconPill,
  IconMail,
  IconPhone,
  IconAlertTriangle,
} from "@tabler/icons-react"
import { LanguageSwitcher } from "@/components/language-switcher"
import { ThemeToggle } from "@/components/theme-toggle"
import { useLocale } from "@/components/providers/locale-provider"
import { AudioScrubber } from "@/components/shared/waveform"
import { SiteFooter } from "@/components/site-footer"
import { Spotlight } from "@workspace/ui/components/spotlight"

// ============================================================================
// CARD STARS - Floating medical card elements as ambient background
// ============================================================================

const CARD_STARS = [
  // Top-left zone
  { icon: IconFileTypePdf, label: "PDF", x: 5, y: 8, size: "md" as const, opacity: 0.5, duration: 22, delay: 0 },
  { icon: IconHeartbeat, label: "ECG", x: 12, y: 28, size: "sm" as const, opacity: 0.35, duration: 26, delay: 2 },
  { icon: IconFlask, label: "Lab", x: 3, y: 55, size: "lg" as const, opacity: 0.45, duration: 19, delay: 4 },
  { icon: IconMicrophone, label: "Voice", x: 18, y: 72, size: "sm" as const, opacity: 0.3, duration: 24, delay: 1 },
  { icon: IconReportMedical, label: "Report", x: 8, y: 85, size: "md" as const, opacity: 0.4, duration: 21, delay: 3 },
  // Top-right zone
  { icon: IconRadioactive, label: "X-Ray", x: 85, y: 6, size: "lg" as const, opacity: 0.5, duration: 20, delay: 1 },
  { icon: IconPhoto, label: "Scan", x: 92, y: 30, size: "sm" as const, opacity: 0.35, duration: 27, delay: 3 },
  { icon: IconHeart, label: "Heart", x: 78, y: 18, size: "md" as const, opacity: 0.4, duration: 23, delay: 5 },
  { icon: IconFileText, label: "Doc", x: 95, y: 55, size: "sm" as const, opacity: 0.3, duration: 25, delay: 2 },
  { icon: IconHeartbeat, label: "Pulse", x: 88, y: 75, size: "md" as const, opacity: 0.45, duration: 18, delay: 0 },
  // Far left edge
  { icon: IconPhoto, label: "CT", x: 1, y: 38, size: "sm" as const, opacity: 0.3, duration: 28, delay: 6 },
  { icon: IconReportMedical, label: "MRI", x: 15, y: 48, size: "lg" as const, opacity: 0.5, duration: 17, delay: 2 },
  // Far right edge
  { icon: IconFlask, label: "Test", x: 97, y: 42, size: "md" as const, opacity: 0.4, duration: 22, delay: 4 },
  { icon: IconMicrophone, label: "Memo", x: 82, y: 88, size: "sm" as const, opacity: 0.35, duration: 26, delay: 1 },
  // Bottom-left zone
  { icon: IconRadioactive, label: "DICOM", x: 10, y: 92, size: "sm" as const, opacity: 0.3, duration: 24, delay: 5 },
  { icon: IconHeart, label: "Vitals", x: 22, y: 6, size: "sm" as const, opacity: 0.35, duration: 29, delay: 3 },
  // Bottom-right zone
  { icon: IconFileTypePdf, label: "Rx", x: 90, y: 90, size: "lg" as const, opacity: 0.45, duration: 20, delay: 2 },
  { icon: IconFlask, label: "Blood", x: 75, y: 5, size: "sm" as const, opacity: 0.3, duration: 25, delay: 4 },
  // Extra scatter
  { icon: IconReportMedical, label: "Note", x: 25, y: 90, size: "md" as const, opacity: 0.4, duration: 21, delay: 0 },
  { icon: IconPhoto, label: "Ultra", x: 72, y: 92, size: "sm" as const, opacity: 0.35, duration: 23, delay: 6 },
  { icon: IconHeartbeat, label: "EKG", x: 2, y: 15, size: "md" as const, opacity: 0.45, duration: 19, delay: 1 },
  { icon: IconRadioactive, label: "PET", x: 96, y: 15, size: "sm" as const, opacity: 0.3, duration: 27, delay: 3 },
  { icon: IconFileText, label: "Lab", x: 20, y: 58, size: "sm" as const, opacity: 0.3, duration: 24, delay: 5 },
  { icon: IconMicrophone, label: "Audio", x: 80, y: 55, size: "md" as const, opacity: 0.4, duration: 22, delay: 2 },
] as const

const CARD_SIZES = {
  sm: { width: 48, iconSize: 16, textSize: "text-[8px]", padding: "p-2", gap: "gap-0.5" },
  md: { width: 60, iconSize: 20, textSize: "text-[9px]", padding: "p-2.5", gap: "gap-1" },
  lg: { width: 72, iconSize: 24, textSize: "text-[10px]", padding: "p-3", gap: "gap-1" },
} as const

function CardStars() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {CARD_STARS.map((card, i) => {
        const sizeConfig = CARD_SIZES[card.size]
        const Icon = card.icon
        const floatY = 10 + (i % 3) * 5 // 10-20px drift

        return (
          <motion.div
            key={`${card.label}-${i}`}
            className="absolute hidden sm:block"
            style={{
              left: `${card.x}%`,
              top: `${card.y}%`,
              willChange: "transform",
            }}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{
              opacity: card.opacity,
              scale: 1,
              y: [0, -floatY, 0, floatY * 0.6, 0],
              rotate: [0, 3, 0, -3, 0],
            }}
            transition={{
              opacity: { delay: 0.3 + card.delay * 0.15, duration: 0.8 },
              scale: { delay: 0.3 + card.delay * 0.15, duration: 0.8 },
              y: {
                delay: card.delay,
                duration: card.duration,
                repeat: Infinity,
                repeatType: "mirror",
                ease: "easeInOut",
              },
              rotate: {
                delay: card.delay + 1,
                duration: card.duration * 1.2,
                repeat: Infinity,
                repeatType: "mirror",
                ease: "easeInOut",
              },
            }}
          >
            <div
              className={`flex flex-col items-center ${sizeConfig.gap} ${sizeConfig.padding} rounded-2xl bg-card/80 backdrop-blur-sm border border-border shadow-xl`}
              style={{ width: sizeConfig.width }}
            >
              <Icon
                className="text-foreground/50"
                style={{ width: sizeConfig.iconSize, height: sizeConfig.iconSize }}
                strokeWidth={1.5}
              />
              <span className={`${sizeConfig.textSize} text-muted-foreground font-medium leading-none`}>
                {card.label}
              </span>
            </div>
          </motion.div>
        )
      })}
    </div>
  )
}

// ============================================================================
// PRODUCT TOUR - Scroll-driven vertical timeline
// ============================================================================

// Voice waveform data for the static preview
// prettier-ignore
const VOICE_WAVEFORM = [
  0.03, 0.04, 0.05, 0.04, 0.06, 0.05, 0.07, 0.06,
  0.12, 0.18, 0.30, 0.45, 0.52, 0.48, 0.55, 0.60,
  0.65, 0.72, 0.58, 0.70, 0.80, 0.75, 0.68, 0.82,
  0.78, 0.65, 0.72, 0.85, 0.90, 0.78, 0.70, 0.62,
  0.20, 0.12, 0.10, 0.15,
  0.40, 0.55, 0.70, 0.82, 0.88, 0.92, 0.85, 0.95,
  0.90, 0.88, 0.78, 0.85, 0.80, 0.72, 0.68, 0.60,
  0.15, 0.08, 0.10, 0.12,
  0.35, 0.48, 0.55, 0.62, 0.58, 0.65, 0.60, 0.55,
  0.52, 0.58, 0.62, 0.55, 0.50, 0.48, 0.42, 0.38,
  0.10, 0.08, 0.12,
  0.30, 0.42, 0.50, 0.55, 0.60, 0.52, 0.48, 0.55,
  0.50, 0.45, 0.40, 0.35, 0.30,
  0.22, 0.18, 0.15, 0.12, 0.10, 0.08,
  0.06, 0.05, 0.04, 0.03, 0.03, 0.02,
]

const PRODUCT_TOUR_STEPS = [
  { icon: IconUser, key: "step1" },
  { icon: IconMicrophone, key: "step2" },
  { icon: IconRadioactive, key: "step3" },
  { icon: IconFileText, key: "step4" },
  { icon: IconPill, key: "step5" },
  { icon: IconSparkles, key: "step6" },
  { icon: IconShare2, key: "step7" },
] as const

const PREVIEW_MEDICATIONS = [
  { name: "Apixaban", dosage: "5mg", frequency: "Twice daily", image: "/images/medication/apixaban.jpeg" },
  { name: "Astatin", dosage: "40mg", frequency: "Twice daily", image: "/images/medication/astatin.png" },
  { name: "Exforge", dosage: "10mg", frequency: "Once daily", image: "/images/medication/exforge.webp" },
] as const

function ProductShowcase({ t }: { t: (key: string) => string }) {
  const sectionRef = useRef<HTMLElement>(null)
  const previewScrollRef = useRef<HTMLDivElement>(null)
  const spotlightRefs = useRef<(HTMLDivElement | null)[]>([])
  const headerRef = useRef(null)
  const isHeaderInView = useInView(headerRef, { once: true, margin: "-100px" })
  const isRtl = typeof document !== "undefined" && document.documentElement.dir === "rtl"

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  })

  // Page-scroll driven step
  const activeStepRaw = useTransform(scrollYProgress, [0.2, 0.88], [0, 7])
  const lineScaleY = useTransform(scrollYProgress, [0.2, 0.88], [0, 1])
  const [scrollStep, setScrollStep] = useState(0)
  const prevStepRef = useRef(-1)

  // Simulate voice note playback when step 1 (voice notes) is active
  const [voiceTime, setVoiceTime] = useState(0)
  const voiceDuration = 47

  useEffect(() => {
    if (scrollStep !== 1) {
      setVoiceTime(0)
      return
    }
    const interval = setInterval(() => {
      setVoiceTime((t) => (t >= voiceDuration ? 0 : t + 0.1))
    }, 100)
    return () => clearInterval(interval)
  }, [scrollStep])

  // Auto-cycle imaging studies when step 2 (imaging) is active
  const IMAGING_STUDIES = [
    { name: "MRI Brain", src: "/images/mri-preview.jpg" },
    { name: "Chest X-Ray", src: "/images/xray-preview.jpg" },
    { name: "CT Abdomen", src: "/images/abdominal-preview.jpg" },
    { name: "Echo", src: "/images/echo-preview.jpg" },
  ] as const
  const [activeStudy, setActiveStudy] = useState(0)

  useEffect(() => {
    if (scrollStep !== 2) {
      setActiveStudy(0)
      return
    }
    const interval = setInterval(() => {
      setActiveStudy((i) => (i + 1) % IMAGING_STUDIES.length)
    }, 2000)
    return () => clearInterval(interval)
  }, [scrollStep])

  // Update active step and auto-scroll preview when page scroll changes
  useMotionValueEvent(activeStepRaw, "change", (v) => {
    const step = Math.max(0, Math.min(6, Math.floor(v)))
    setScrollStep(step)

    if (step === prevStepRef.current) return
    prevStepRef.current = step

    const el = spotlightRefs.current[step]
    const container = previewScrollRef.current
    if (!el || !container) return
    {
      const chromeHeight = 48
      const containerRect = container.getBoundingClientRect()
      const elRect = el.getBoundingClientRect()
      const scrollTop = container.scrollTop + elRect.top - containerRect.top - chromeHeight - 12
      container.scrollTo({ top: Math.max(0, scrollTop), behavior: "smooth" })
    }
  })

  // Spotlight helper: active section glows brightly, others fade out
  const spot = (idx: number) =>
    scrollStep === idx
      ? "ring-2 ring-foreground/30 shadow-[0_0_40px_-5px_hsl(var(--foreground)/0.25)] scale-[1.01]"
      : "opacity-[0.15] blur-[0.5px]"

  return (
    <section ref={sectionRef} className="bg-muted/30">
      {/* Beam animation keyframes */}
      <style>{`
        @keyframes beam-flow {
          from { background-position-x: 0; }
          to { background-position-x: 200px; }
        }
        @keyframes beam-flow-rtl {
          from { background-position-x: 0; }
          to { background-position-x: -200px; }
        }
        @keyframes beam-breathe {
          0%, 100% { opacity: 0.6; transform: translateY(-50%) scaleY(1); }
          50% { opacity: 1; transform: translateY(-50%) scaleY(1.15); }
        }
        @keyframes beam-sweep {
          from { -webkit-mask-position: 150% 0; mask-position: 150% 0; }
          to { -webkit-mask-position: 0% 0; mask-position: 0% 0; }
        }
      `}</style>
      {/* Header */}
      <motion.div
        ref={headerRef}
        initial={{ opacity: 0, y: 20 }}
        animate={isHeaderInView ? { opacity: 1, y: 0 } : {}}
        transition={{ duration: 0.6 }}
        className="text-center pt-24 pb-12 px-6"
      >
        <h2 className="text-3xl md:text-4xl font-semibold tracking-tight mb-3">
          {t("landing.productTour.title")}
        </h2>
        <p className="text-muted-foreground">
          {t("landing.productTour.subtitle")}
        </p>
      </motion.div>

      {/* Two-column layout */}
      <div className="max-w-7xl mx-auto px-6 pb-8 lg:pb-24 overflow-visible">
        <div className="lg:grid lg:grid-cols-[300px_1fr] lg:gap-10 overflow-visible">

          {/* ── Preview (top on mobile sticky, right on desktop sticky) ── */}
          <div className="sticky top-[24vh] z-10 pb-1 lg:pb-0 lg:order-2 lg:static lg:top-auto">
            <div className="lg:sticky lg:top-24 relative">
              <div
                ref={previewScrollRef}
                className="h-[45vh] lg:h-[calc(100vh-8rem)] mx-auto w-[80vw] lg:w-auto lg:max-w-none overflow-hidden rounded-xl lg:rounded-2xl border border-border bg-card shadow-2xl"
              >
                {/* Browser Chrome */}
                <div
                  ref={(el) => { spotlightRefs.current[6] = el }}
                  className={`sticky top-0 z-10 flex items-center gap-1.5 lg:gap-2 px-2.5 py-2 lg:px-4 lg:py-3 border-b border-border bg-muted/80 backdrop-blur-sm transition-all duration-500 cursor-default ${
                    scrollStep === 6 ? "bg-foreground/10 ring-1 ring-foreground/20" : ""
                  }`}
                >
                  <div className="flex items-center gap-1 lg:gap-1.5">
                    <div className="size-2 lg:size-3 rounded-full bg-[#FF5F57]" />
                    <div className="size-2 lg:size-3 rounded-full bg-[#FEBC2E]" />
                    <div className="size-2 lg:size-3 rounded-full bg-[#28C840]" />
                  </div>
                  <div className="flex-1 mx-2 lg:mx-4">
                    <div
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg bg-background border max-w-md mx-auto transition-all duration-500 ${
                        scrollStep === 6
                          ? "border-foreground/40 ring-2 ring-foreground/20 shadow-[0_0_20px_-5px_hsl(var(--foreground)/0.15)]"
                          : "border-border"
                      }`}
                    >
                      <IconExternalLink className="size-3 lg:size-3.5 text-muted-foreground shrink-0" />
                      <span className="text-[9px] lg:text-xs text-muted-foreground font-mono truncate">hlty.co/share/abdulaziz-381</span>
                      <div className="hidden lg:flex ms-auto items-center gap-1 shrink-0">
                        <div className="size-1.5 rounded-full bg-green-500" />
                        <span className="text-[10px] text-green-600 dark:text-green-400 font-medium">Secure</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Preview Content */}
                <div className="p-3 lg:p-5 space-y-3 lg:space-y-4">

                  {/* S0: Personal Info */}
                  <div
                    ref={(el) => { spotlightRefs.current[0] = el }}
                    className={`p-4 rounded-2xl border bg-foreground/[0.02] transition-all duration-500 cursor-default ${spot(0)}`}
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <div className="size-12 rounded-2xl overflow-hidden border border-border shrink-0">
                        <img
                          src="https://api.dicebear.com/9.x/lorelei/svg?seed=Abdulaziz"
                          alt=""
                          className="size-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold">Abdulaziz Hameed</h3>
                        <p className="text-[10px] text-muted-foreground">Male, 42 years old</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 mb-3">
                      <div className="rounded-lg bg-muted/50 p-1.5 text-center">
                        <p className="text-[8px] text-muted-foreground uppercase">Blood</p>
                        <p className="text-[11px] font-semibold">O+</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-1.5 text-center">
                        <p className="text-[8px] text-muted-foreground uppercase">Height</p>
                        <p className="text-[11px] font-semibold">178cm</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-1.5 text-center">
                        <p className="text-[8px] text-muted-foreground uppercase">Weight</p>
                        <p className="text-[11px] font-semibold">82kg</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-1.5 text-center">
                        <p className="text-[8px] text-muted-foreground uppercase">Age</p>
                        <p className="text-[11px] font-semibold">42</p>
                      </div>
                    </div>
                    <div className="space-y-1.5 mb-3">
                      <div className="flex items-center gap-2">
                        <IconMail className="size-3 text-muted-foreground shrink-0" />
                        <span className="text-[10px] text-muted-foreground">abdulaziz.h@halaty.com</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <IconPhone className="size-3 text-muted-foreground shrink-0" />
                        <span className="text-[10px] text-muted-foreground">+966 55 XXX XXXX</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[9px] font-medium text-red-600 dark:text-red-400">
                        <IconAlertTriangle className="size-2.5" />
                        Penicillin Allergy
                      </span>
                      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[9px] font-medium text-amber-600 dark:text-amber-400">
                        Type 2 Diabetes
                      </span>
                      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[9px] font-medium text-amber-600 dark:text-amber-400">
                        Hypertension
                      </span>
                    </div>
                  </div>

                  {/* S1: Voice Notes */}
                  <div
                    ref={(el) => { spotlightRefs.current[1] = el }}
                    className={`rounded-2xl transition-all duration-500 cursor-default ${spot(1)}`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <IconMicrophone className="size-3.5 text-muted-foreground" />
                      <h4 className="text-xs font-semibold">{t("landing.sharedProfile.voiceNotes")}</h4>
                      <span className="text-[10px] text-muted-foreground ms-auto">1 {t("landing.sharedProfile.recording")}</span>
                    </div>
                    <div className="rounded-xl border border-border bg-card p-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          {scrollStep === 1 ? <IconPlayerPauseFilled className="size-3" /> : <IconPlayerPlayFilled className="size-3" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium truncate">{t("landing.sharedProfile.voiceNoteTitle")}</p>
                          <p className="text-[10px] text-muted-foreground">Jan 20, 2026 &bull; 0:47</p>
                        </div>
                        <span className="text-[10px] tabular-nums text-muted-foreground shrink-0">
                          {Math.floor(voiceTime / 60)}:{String(Math.floor(voiceTime % 60)).padStart(2, "0")} / 0:47
                        </span>
                      </div>
                      <div className="mt-2">
                        <AudioScrubber
                          data={VOICE_WAVEFORM}
                          currentTime={voiceTime}
                          duration={voiceDuration}
                          onSeek={() => {}}
                          height={24}
                          barWidth={2}
                          barGap={1.5}
                          barRadius={1.5}
                          barColor="hsl(var(--muted-foreground))"
                          showHandle={false}
                        />
                      </div>
                    </div>
                  </div>

                  {/* S2: Medical Imaging */}
                  <div
                    ref={(el) => { spotlightRefs.current[2] = el }}
                    className={`rounded-2xl transition-all duration-500 cursor-default ${spot(2)}`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <IconRadioactive className="size-3.5 text-muted-foreground" />
                      <h4 className="text-xs font-semibold">{t("landing.sharedProfile.medicalImaging")}</h4>
                      <span className="text-[10px] text-muted-foreground ms-auto">4 {t("landing.sharedProfile.studiesAvailable")}</span>
                    </div>
                    <div className="rounded-xl border border-border bg-black/95 overflow-hidden">
                      <div className="flex items-center gap-1 px-2.5 py-1.5 border-b border-white/10 bg-black/50">
                        {[IconZoomIn, IconZoomOut, IconAdjustments, IconGridDots].map((ToolIcon, idx) => (
                          <ToolIcon key={idx} className="size-3 text-white/40" />
                        ))}
                        <span className="text-[9px] text-white/30 ms-1.5">100%</span>
                      </div>
                      <div className="flex">
                        <div className="w-20 border-e border-white/10 bg-black/30 p-1.5 space-y-1">
                          {IMAGING_STUDIES.map((study, idx) => (
                            <div
                              key={study.name}
                              className={`p-1.5 rounded text-[8px] cursor-pointer transition-colors ${
                                idx === activeStudy ? "bg-white/10 text-white/70" : "text-white/30 hover:text-white/50"
                              }`}
                              onClick={() => setActiveStudy(idx)}
                            >
                              {study.name}
                            </div>
                          ))}
                        </div>
                        <div className="flex-1 bg-black relative p-6">
                          {IMAGING_STUDIES.map((study, idx) => (
                            <img
                              key={study.name}
                              src={study.src}
                              alt={study.name}
                              className={`max-w-[70%] mx-auto h-auto rounded object-contain transition-opacity duration-500 ${
                                idx === activeStudy ? "opacity-100" : "opacity-0 absolute inset-0 p-6 m-auto"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* S3: Documents */}
                  <div
                    ref={(el) => { spotlightRefs.current[3] = el }}
                    className={`rounded-2xl transition-all duration-500 cursor-default ${spot(3)}`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <IconFileText className="size-3.5 text-muted-foreground" />
                      <h4 className="text-xs font-semibold">{t("landing.sharedProfile.documentsReports")}</h4>
                      <span className="text-[10px] text-muted-foreground ms-auto">4 {t("landing.sharedProfile.files")}</span>
                    </div>
                    <div className="rounded-xl border border-border bg-card overflow-hidden divide-y divide-border">
                      {[
                        { name: "Blood Test Results", pages: "3 pages" },
                        { name: "Radiology Report", pages: "2 pages" },
                        { name: "Prescription", pages: "1 page" },
                        { name: "Discharge Summary", pages: "5 pages" },
                      ].map((doc) => (
                        <div key={doc.name} className="flex items-center gap-2.5 p-2.5">
                          <div className="size-7 rounded bg-red-500/10 flex items-center justify-center shrink-0">
                            <IconFileTypePdf className="size-3.5 text-red-500" />
                          </div>
                          <div>
                            <p className="text-xs font-medium">{doc.name}</p>
                            <p className="text-[10px] text-muted-foreground">{doc.pages}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* S4: Medications */}
                  <div
                    ref={(el) => { spotlightRefs.current[4] = el }}
                    className={`rounded-2xl transition-all duration-500 cursor-default ${spot(4)}`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <IconPill className="size-3.5 text-muted-foreground" />
                      <h4 className="text-xs font-semibold">{t("medications.title")}</h4>
                      <span className="text-[10px] text-muted-foreground ms-auto">3 medications</span>
                    </div>
                    <div className="rounded-xl border border-border bg-card overflow-hidden">
                      <table className="w-full text-[10px]">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="text-start text-muted-foreground font-medium px-2.5 py-1.5">Medication</th>
                            <th className="text-start text-muted-foreground font-medium px-2.5 py-1.5">Dosage</th>
                            <th className="text-start text-muted-foreground font-medium px-2.5 py-1.5">Frequency</th>
                            <th className="text-start text-muted-foreground font-medium px-2.5 py-1.5">End Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {PREVIEW_MEDICATIONS.map((med) => (
                            <tr key={med.name}>
                              <td className="px-2.5 py-2">
                                <div className="flex items-center gap-2">
                                  <div className="size-8 rounded-lg bg-muted overflow-hidden shrink-0">
                                    <img src={med.image} alt={med.name} className="size-full object-cover" />
                                  </div>
                                  <span className="font-medium text-xs">{med.name.toLowerCase()}</span>
                                </div>
                              </td>
                              <td className="px-2.5 py-2 text-muted-foreground">{med.dosage}</td>
                              <td className="px-2.5 py-2 text-muted-foreground">{med.frequency}</td>
                              <td className="px-2.5 py-2">
                                <span className="text-muted-foreground">Ongoing</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* S5: AI / Lab Results */}
                  <div
                    ref={(el) => { spotlightRefs.current[5] = el }}
                    className={`rounded-2xl transition-all duration-500 cursor-default ${spot(5)}`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <IconSparkles className="size-3.5 text-muted-foreground" />
                      <h4 className="text-xs font-semibold">{t("landing.labResults.title")}</h4>
                      <span className="text-[9px] bg-foreground/10 text-foreground/60 px-1.5 py-0.5 rounded-full font-medium ms-1">AI</span>
                    </div>
                    <div className="rounded-xl border border-border bg-card p-3">
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { name: "Hemoglobin", value: "14.2", unit: "g/dL", status: "normal" },
                          { name: "Glucose", value: "98", unit: "mg/dL", status: "normal" },
                          { name: "Cholesterol", value: "215", unit: "mg/dL", status: "high" },
                          { name: "Creatinine", value: "1.1", unit: "mg/dL", status: "normal" },
                          { name: "TSH", value: "2.4", unit: "mIU/L", status: "normal" },
                          { name: "Vitamin D", value: "28", unit: "ng/mL", status: "low" },
                        ].map((r) => (
                          <div key={r.name} className="p-2 rounded-lg bg-muted/30 border border-border">
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-[8px] text-muted-foreground uppercase tracking-wider">{r.name}</span>
                              <span
                                className={`text-[7px] px-1 py-0.5 rounded-full font-medium ${
                                  r.status === "normal"
                                    ? "bg-green-500/10 text-green-600 dark:text-green-400"
                                    : r.status === "high"
                                    ? "bg-red-500/10 text-red-600 dark:text-red-400"
                                    : "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400"
                                }`}
                              >
                                {t(`landing.labResults.${r.status}`)}
                              </span>
                            </div>
                            <p className="text-sm font-semibold">
                              {r.value}
                              <span className="text-[9px] text-muted-foreground ms-0.5">{r.unit}</span>
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                </div>
              </div>

              {/* Floating badge - desktop only */}
              <div
                className={`hidden lg:flex absolute -bottom-5 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 items-center gap-2 px-4 py-2 rounded-full bg-foreground text-background text-sm font-medium shadow-xl transition-all duration-500 whitespace-nowrap ${
                  scrollStep === 6 ? "ring-2 ring-foreground/40 scale-110 shadow-[0_0_40px_-5px_hsl(var(--foreground)/0.3)]" : ""
                }`}
              >
                <IconWorld className="size-4" />
                <span>{t("landing.sharedProfile.doctorsWorldwide")}</span>
              </div>

              {/* Mobile: progress dots + step info */}
              <div className="lg:hidden">
                <div className="flex justify-center gap-1.5 mt-3">
                  {PRODUCT_TOUR_STEPS.map((_, di) => (
                    <div
                      key={di}
                      className={`size-1.5 rounded-full transition-colors duration-300 ${
                        di === scrollStep ? "bg-foreground" : di < scrollStep ? "bg-foreground/40" : "bg-border"
                      }`}
                    />
                  ))}
                </div>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={scrollStep}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16 }}
                    transition={{ duration: 0.3 }}
                    className="mt-3 px-2"
                  >
                    {(() => {
                      const step = PRODUCT_TOUR_STEPS[scrollStep]
                      if (!step) return null
                      const StepIcon = step.icon
                      return (
                        <div className="flex items-start gap-3">
                          <div className="size-9 rounded-full bg-foreground flex items-center justify-center shrink-0">
                            <StepIcon className="size-4 text-background" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="text-sm font-semibold">{t(`landing.productTour.${step.key}.title`)}</h3>
                            <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">{t(`landing.productTour.${step.key}.description`)}</p>
                          </div>
                        </div>
                      )
                    })()}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* ── Timeline (invisible scroll spacers on mobile, left column on desktop) ── */}
          <div className="lg:order-1 relative lg:pt-[120px] overflow-visible">
            {/* Background line - desktop only */}
            <div className="hidden lg:block absolute start-6 top-[120px] bottom-0 w-[2px] bg-border" />
            {/* Fill line - desktop only */}
            <motion.div
              className="hidden lg:block absolute start-6 top-[120px] bottom-0 w-[2px] bg-foreground origin-top"
              style={{ scaleY: lineScaleY, willChange: "transform" }}
            />

            <div className="lg:space-y-[40vh]">
              {PRODUCT_TOUR_STEPS.map((step, i) => {
                const Icon = step.icon
                const isActive = scrollStep === i
                const isCompleted = scrollStep > i
                return (
                  <div key={step.key} className="relative h-[70vh] lg:h-auto">
                    {/* Desktop: full step layout with spotlight, circle, text */}
                    <div className="hidden lg:flex items-start gap-6 cursor-default">
                      {/* Animated light beam with particles — sweep reveal wrapper */}
                      <div
                        className={`absolute pointer-events-none ${
                          isActive ? "" : "opacity-0 transition-opacity duration-700"
                        }`}
                        style={{
                          insetInlineStart: "-50vw",
                          width: "calc(50vw + 200%)",
                          top: "-60px",
                          height: "calc(100% + 120px)",
                          maskImage: "linear-gradient(to right, black 0%, black 65%, transparent 100%)",
                          WebkitMaskImage: "linear-gradient(to right, black 0%, black 65%, transparent 100%)",
                          maskSize: "200% 100%",
                          WebkitMaskSize: "200% 100%",
                          maskRepeat: "no-repeat",
                          WebkitMaskRepeat: "no-repeat",
                          animation: isActive ? "beam-sweep 2s ease-out forwards" : "none",
                        }}
                      >
                        {/* Inner: soft cone shape mask */}
                        <div
                          className="absolute inset-0"
                          style={{
                            maskImage: `radial-gradient(ellipse 70% 55% at ${isRtl ? "35%" : "65%"} 50%, black 25%, transparent 70%)`,
                            WebkitMaskImage: `radial-gradient(ellipse 70% 55% at ${isRtl ? "35%" : "65%"} 50%, black 25%, transparent 70%)`,
                          }}
                        >
                          {/* Soft outer glow - breathing */}
                          <div
                            className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-full ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-transparent via-foreground/[0.03] to-foreground/[0.12]"
                            style={{
                              filter: "blur(40px)",
                              animation: isActive ? "beam-breathe 4s ease-in-out infinite" : "none",
                            }}
                          />
                          {/* Inner bright core */}
                          <div
                            className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-16 ltr:bg-gradient-to-r rtl:bg-gradient-to-l from-transparent via-foreground/[0.02] to-foreground/[0.08]"
                            style={{ filter: "blur(20px)" }}
                          />
                          {/* Flowing star dust particles */}
                          <div
                            className="absolute inset-0 overflow-hidden"
                            style={{
                              opacity: 0.4,
                              backgroundImage: "radial-gradient(1.5px 1.5px at 12% 22%, var(--foreground), transparent), radial-gradient(1px 1px at 28% 68%, var(--foreground), transparent), radial-gradient(2px 2px at 45% 35%, var(--foreground), transparent), radial-gradient(1px 1px at 58% 78%, var(--foreground), transparent), radial-gradient(1.5px 1.5px at 72% 18%, var(--foreground), transparent), radial-gradient(1px 1px at 85% 58%, var(--foreground), transparent), radial-gradient(2px 2px at 8% 52%, var(--foreground), transparent), radial-gradient(1px 1px at 38% 42%, var(--foreground), transparent), radial-gradient(1.5px 1.5px at 65% 88%, var(--foreground), transparent), radial-gradient(1px 1px at 92% 32%, var(--foreground), transparent), radial-gradient(2px 2px at 18% 75%, var(--foreground), transparent), radial-gradient(1px 1px at 78% 48%, var(--foreground), transparent)",
                              backgroundSize: "200px 100%",
                              animation: isActive ? `${isRtl ? "beam-flow-rtl" : "beam-flow"} 3s linear infinite` : "none",
                            }}
                          />
                          {/* Second particle layer - slower, offset */}
                          <div
                            className="absolute inset-0 overflow-hidden"
                            style={{
                              opacity: 0.25,
                              backgroundImage: "radial-gradient(2px 2px at 5% 30%, var(--foreground), transparent), radial-gradient(1.5px 1.5px at 22% 82%, var(--foreground), transparent), radial-gradient(1px 1px at 42% 15%, var(--foreground), transparent), radial-gradient(2px 2px at 68% 62%, var(--foreground), transparent), radial-gradient(1.5px 1.5px at 88% 42%, var(--foreground), transparent), radial-gradient(1px 1px at 52% 55%, var(--foreground), transparent)",
                              backgroundSize: "160px 100%",
                              animation: isActive ? `${isRtl ? "beam-flow-rtl" : "beam-flow"} 5s linear infinite` : "none",
                            }}
                          />
                          {/* Noise grain texture */}
                          {isActive && (
                            <svg className="absolute inset-0 w-full h-full mix-blend-soft-light" style={{ opacity: 0.2 }} aria-hidden="true">
                              <filter id={`grain-${i}`}>
                                <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="4" seed={i * 7 + 3} />
                                <feColorMatrix type="saturate" values="0" />
                              </filter>
                              <rect width="100%" height="100%" filter={`url(#grain-${i})`} />
                            </svg>
                          )}
                        </div>
                      </div>

                      {/* Circle */}
                      <div
                        className={`relative z-10 flex size-12 shrink-0 items-center justify-center rounded-full transition-all duration-500 ${
                          isActive
                            ? "bg-foreground shadow-[0_0_30px_-4px_hsl(var(--foreground)/0.4)]"
                            : isCompleted
                            ? "bg-foreground"
                            : "bg-card border border-border"
                        }`}
                      >
                        {isCompleted ? (
                          <IconCheck className="size-5 text-background" />
                        ) : (
                          <Icon
                            className={`size-5 transition-colors duration-500 ${
                              isActive ? "text-background" : "text-muted-foreground"
                            }`}
                          />
                        )}
                      </div>

                      {/* Text block */}
                      <div
                        className={`flex-1 transition-all duration-500 ${
                          isActive
                            ? "opacity-100"
                            : isCompleted
                            ? "opacity-60"
                            : "opacity-40"
                        }`}
                      >
                        <h3 className="text-base font-semibold mb-1">
                          {t(`landing.productTour.${step.key}.title`)}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {t(`landing.productTour.${step.key}.description`)}
                        </p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

        </div>
      </div>
    </section>
  )
}

// ============================================================================
// BENTO GRID FEATURES - Uneven grid layout
// ============================================================================

function BentoFeatures({ t }: { t: (key: string) => string }) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-100px" })

  return (
    <section ref={ref} className="py-24 px-6">
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          className="text-center mb-12"
        >
          <h2 className="text-3xl md:text-4xl font-semibold tracking-tight mb-3">
            {t("landing.bento.title")}
          </h2>
          <p className="text-muted-foreground">
            {t("landing.bento.subtitle")}
          </p>
        </motion.div>

        {/* Bento Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 auto-rows-[180px]">
          {/* Upload - Large */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.1 }}
            className="col-span-2 row-span-2 rounded-2xl overflow-hidden bg-zinc-300/30 p-[1px] dark:bg-zinc-700/30"
          >
            <Spotlight className="from-blue-600 via-blue-500 to-blue-400 blur-3xl dark:from-blue-200 dark:via-blue-300 dark:to-blue-400" size={124} />
            <div className="relative h-full w-full rounded-2xl bg-card p-6 flex flex-col justify-between">
              <div>
                <div className="size-12 rounded-xl bg-muted flex items-center justify-center mb-4">
                  <IconUpload className="size-6 text-foreground/60" />
                </div>
                <h3 className="text-xl font-semibold mb-2">{t("landing.bento.upload.title")}</h3>
                <p className="text-muted-foreground text-sm">
                  {t("landing.bento.upload.description")}
                </p>
              </div>
              <div className="flex gap-2 flex-wrap">
                {["PDF", "DICOM", "PNG", "JPG"].map(type => (
                  <span key={type} className="px-2 py-1 rounded-md bg-muted text-xs text-muted-foreground">{type}</span>
                ))}
              </div>
            </div>
          </motion.div>

          {/* AI Insights - Medium */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.2 }}
            className="col-span-1 row-span-1 rounded-2xl overflow-hidden bg-zinc-300/30 p-[1px] dark:bg-zinc-700/30"
          >
            <Spotlight className="from-blue-600 via-blue-500 to-blue-400 blur-3xl dark:from-blue-200 dark:via-blue-300 dark:to-blue-400" size={124} />
            <div className="relative h-full w-full rounded-2xl bg-card p-5">
              <IconSparkles className="size-8 text-foreground/60 mb-3" />
              <h3 className="font-semibold mb-1">{t("landing.bento.aiInsights.title")}</h3>
              <p className="text-xs text-muted-foreground">{t("landing.bento.aiInsights.description")}</p>
            </div>
          </motion.div>

          {/* Share - Medium */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.3 }}
            className="col-span-1 row-span-1 rounded-2xl overflow-hidden bg-zinc-300/30 p-[1px] dark:bg-zinc-700/30"
          >
            <Spotlight className="from-blue-600 via-blue-500 to-blue-400 blur-3xl dark:from-blue-200 dark:via-blue-300 dark:to-blue-400" size={124} />
            <div className="relative h-full w-full rounded-2xl bg-card p-5">
              <IconQrcode className="size-8 text-foreground/60 mb-3" />
              <h3 className="font-semibold mb-1">{t("landing.bento.qrShare.title")}</h3>
              <p className="text-xs text-muted-foreground">{t("landing.bento.qrShare.description")}</p>
            </div>
          </motion.div>

          {/* Family - Wide */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.4 }}
            className="col-span-2 row-span-1 rounded-2xl overflow-hidden bg-zinc-300/30 p-[1px] dark:bg-zinc-700/30"
          >
            <Spotlight className="from-blue-600 via-blue-500 to-blue-400 blur-3xl dark:from-blue-200 dark:via-blue-300 dark:to-blue-400" size={124} />
            <div className="relative h-full w-full rounded-2xl bg-card p-5 flex items-center gap-4">
              <IconUsers className="size-10 text-foreground/60 flex-shrink-0" />
              <div>
                <h3 className="font-semibold mb-1">{t("landing.bento.family.title")}</h3>
                <p className="text-sm text-muted-foreground">{t("landing.bento.family.description")}</p>
              </div>
            </div>
          </motion.div>

          {/* Analytics - Tall */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.5 }}
            className="col-span-1 row-span-2 rounded-2xl overflow-hidden bg-zinc-300/30 p-[1px] dark:bg-zinc-700/30"
          >
            <Spotlight className="from-blue-600 via-blue-500 to-blue-400 blur-3xl dark:from-blue-200 dark:via-blue-300 dark:to-blue-400" size={124} />
            <div className="relative h-full w-full rounded-2xl bg-card p-5 flex flex-col">
              <IconChartBar className="size-8 text-foreground/60 mb-3" />
              <h3 className="font-semibold mb-2">{t("landing.bento.trends.title")}</h3>
              <p className="text-xs text-muted-foreground mb-4">{t("landing.bento.trends.description")}</p>
              <div className="flex-1 flex items-end gap-1">
                {[40, 65, 45, 80, 55, 70].map((h, i) => (
                  <motion.div
                    key={i}
                    className="flex-1 bg-foreground/10 rounded-t"
                    initial={{ height: 0 }}
                    animate={isInView ? { height: `${h}%` } : {}}
                    transition={{ delay: 0.7 + i * 0.1 }}
                  />
                ))}
              </div>
            </div>
          </motion.div>

          {/* Secure - Small */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.6 }}
            className="col-span-1 row-span-1 rounded-2xl overflow-hidden bg-zinc-300/30 p-[1px] dark:bg-zinc-700/30"
          >
            <Spotlight className="from-blue-600 via-blue-500 to-blue-400 blur-3xl dark:from-blue-200 dark:via-blue-300 dark:to-blue-400" size={124} />
            <div className="relative h-full w-full rounded-2xl bg-foreground text-background p-5">
              <IconCheck className="size-8 mb-3" />
              <h3 className="font-semibold mb-1">{t("landing.bento.secure.title")}</h3>
              <p className="text-xs opacity-80">{t("landing.bento.secure.description")}</p>
            </div>
          </motion.div>

          {/* Link Sharing - Medium */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.7 }}
            className="col-span-2 row-span-1 rounded-2xl overflow-hidden bg-zinc-300/30 p-[1px] dark:bg-zinc-700/30"
          >
            <Spotlight className="from-blue-600 via-blue-500 to-blue-400 blur-3xl dark:from-blue-200 dark:via-blue-300 dark:to-blue-400" size={124} />
            <div className="relative h-full w-full rounded-2xl bg-card p-5 flex items-center gap-4">
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted border border-border">
                <IconLink className="size-4 text-muted-foreground" />
                <span className="text-sm font-mono">hlty.co/your-link</span>
              </div>
              <div>
                <h3 className="font-semibold mb-0.5">{t("landing.bento.shortLinks.title")}</h3>
                <p className="text-xs text-muted-foreground">{t("landing.bento.shortLinks.description")}</p>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}

// ============================================================================
// CTA SECTION
// ============================================================================

function CTASection({ t, ctaHref }: { t: (key: string) => string; ctaHref: string }) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-100px" })

  return (
    <section ref={ref} className="py-32 px-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={isInView ? { opacity: 1, y: 0 } : {}}
        className="max-w-2xl mx-auto text-center"
      >
        <h2 className="text-3xl md:text-5xl font-semibold tracking-tight mb-6">
          {t("landing.cta.title")}
        </h2>
        <p className="text-lg text-muted-foreground mb-8">
          {t("landing.cta.description")}
        </p>
        <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
          <Button size="lg" className="px-8 h-12" asChild>
            <Link href={ctaHref}>
              {t("landing.cta.button")}
              <IconArrowRight className="ms-2 size-4 rtl:rotate-180" />
            </Link>
          </Button>
        </motion.div>
        <p className="mt-4 text-sm text-muted-foreground">
          {t("landing.cta.noCreditCard")}
        </p>
      </motion.div>
    </section>
  )
}

// ============================================================================
// AUTH CALLBACK HANDLER - Handles redirects from Supabase auth
// ============================================================================

function AuthCallbackHandler() {
  const searchParams = useSearchParams()
  const router = useRouter()

  // Handle auth callback codes/errors that land on the landing page
  // This happens when Supabase's email links redirect here
  useEffect(() => {
    const code = searchParams.get('code')
    const tokenHash = searchParams.get('token_hash')
    const type = searchParams.get('type')
    const error = searchParams.get('error')
    const errorDescription = searchParams.get('error_description')

    // Handle errors from Supabase (expired links, etc.)
    if (error) {
      const message = errorDescription || error
      router.replace(`/signup?error=${encodeURIComponent(message)}`)
      return
    }

    // Handle token_hash (from custom email template)
    if (tokenHash && type === 'recovery') {
      router.replace(`/auth/callback?token_hash=${tokenHash}&type=recovery`)
      return
    }

    // Handle code (from default email template)
    if (code) {
      const callbackUrl = type
        ? `/auth/callback?code=${code}&type=${type}`
        : `/auth/callback?code=${code}&type=recovery`
      router.replace(callbackUrl)
    }
  }, [searchParams, router])

  return null
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function LandingPage() {
  const { t } = useLocale()
  const { scrollYProgress, scrollY } = useScroll()
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 100, damping: 30 })
  const [isScrolled, setIsScrolled] = useState(false)
  const [getStartedHref, setGetStartedHref] = useState("/signup")

  useMotionValueEvent(scrollY, "change", (v) => setIsScrolled(v > 50))

  useEffect(() => {
    const supabase = createBrowserClient()
    let isMounted = true

    const syncAuthState = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!isMounted) {
        return
      }

      setGetStartedHref(user ? "/dashboard" : "/signup")
    }

    void syncAuthState()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) {
        return
      }
      setGetStartedHref(session?.user ? "/dashboard" : "/signup")
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [])

  return (
    <div className="min-h-screen bg-background">
      {/* Auth callback handler (wrapped in Suspense for SSR) */}
      <Suspense fallback={null}>
        <AuthCallbackHandler />
      </Suspense>

      {/* Progress bar */}
      <motion.div
        style={{ scaleX: smoothProgress }}
        className="fixed top-0 start-0 end-0 h-[2px] bg-foreground origin-start z-50"
      />

      {/* Navigation */}
      <motion.nav
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
          isScrolled
            ? "bg-background/80 backdrop-blur-xl border-b border-border"
            : "bg-transparent"
        }`}
      >
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <motion.div whileHover={{ scale: 1.02 }} className="flex items-center gap-2">
            <div className="size-8 rounded-lg bg-foreground flex items-center justify-center">
              <IconHeart className="size-4 text-background" />
            </div>
            <span className="text-lg font-semibold tracking-tight">Halaty</span>
          </motion.div>

          <div className="flex items-center gap-4">
            <Link
              href="/pricing"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              {t("landing.nav.pricing")}
            </Link>
            <div className="flex items-center gap-1">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Button size="sm" asChild>
                <Link href={getStartedHref}>{t("landing.nav.getStarted")}</Link>
              </Button>
            </motion.div>
          </div>
        </div>
      </motion.nav>

      {/* Hero Section with Gravity Effect */}
      <section className="relative min-h-[80vh] flex flex-col items-center justify-center px-6 pt-24 pb-16 overflow-hidden">
        {/* Floating card stars background */}
        <CardStars />

        {/* Hero content */}
        <div className="relative z-10 max-w-4xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted border border-border mb-8"
          >
            <span className="size-2 rounded-full bg-green-500" />
            <span className="text-sm text-muted-foreground">{t("landing.hero.badge")}</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-semibold tracking-tight leading-[1.1] mb-6"
          >
            {t("landing.hero.title")}<br />
            <span className="text-muted-foreground">{t("landing.hero.titleHighlight")}</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8"
          >
            {t("landing.hero.description")}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-3"
          >
            <Button size="lg" className="px-8 h-12" asChild>
              <Link href={getStartedHref}>
                {t("landing.hero.cta")}
                <IconArrowRight className="ms-2 size-4 rtl:rotate-180" />
              </Link>
            </Button>
          </motion.div>
        </div>
      </section>

      {/* Section 2: Product Showcase — timeline + spotlight preview */}
      <ProductShowcase t={t} />

      {/* Section 3: Bento Grid Features */}
      <BentoFeatures t={t} />

      {/* CTA */}
      <CTASection t={t} ctaHref={getStartedHref} />

      <SiteFooter />
    </div>
  )
}
