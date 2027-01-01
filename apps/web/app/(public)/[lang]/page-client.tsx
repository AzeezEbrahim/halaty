"use client"

import { useEffect, useRef, useState, Suspense } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import Image from "next/image"
import Link from "next/link"
import { motion, AnimatePresence, useScroll, useSpring, useInView, useTransform, useMotionValueEvent } from "framer-motion"
import * as Sentry from "@sentry/nextjs"
import { Button } from "@workspace/ui/components/button"
import {
  IconArrowRight,
  IconBrandGithub,
  IconHeart,
  IconSparkles,
  IconFileText,
  IconPhoto,
  IconFileTypePdf,
  IconHeartbeat,
  IconRadioactive,
  IconReportMedical,
  IconShare2,
  IconWorld,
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
const HealthAIShowcase = dynamic(
  () => import("@/components/landing/health-ai-showcase").then(mod => ({ default: mod.HealthAIShowcase })),
  { ssr: false }
)
import { useLocale } from "@/components/providers/locale-provider"
import { isWebGLAvailable } from "@/lib/utils/webgl"
import { AudioScrubber } from "@/components/shared/waveform"
import { SiteFooter } from "@/components/site-footer"
import { FeatureSection } from "@/components/feature-section"
import { ProblemSection } from "@/components/landing/problem-section"
import { SolutionSection } from "@/components/landing/solution-section"
import { PublicSiteNav } from "@/components/public-site-nav"
import { FaqSection } from "@/components/landing/faq-section"
import { usePublicCta } from "@/lib/hooks/use-public-cta"
import { isDemoMode } from "@/lib/constants/demo"
import { NEW_TAB, SOURCE_URL } from "@/lib/constants/site"
import { localizedHref } from "@/lib/i18n/routing"
import dynamic from "next/dynamic"

const DotScreenShader = dynamic(
  () => import("@/components/dot-shader-background").then(mod => ({ default: mod.DotScreenShader })),
  { ssr: false, loading: () => <DotPatternFallback /> }
)

/** Lightweight CSS-only dot pattern shown while the WebGL shader loads */
function DotPatternFallback() {
  return (
    <div
      className="absolute inset-0"
      style={{
        backgroundImage:
          "radial-gradient(circle, hsl(var(--foreground) / 0.15) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    />
  )
}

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

function _CardStars() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {/* CSS float animation — runs on compositor thread, doesn't block main thread */}
      <style>{`
        @keyframes card-float {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          25% { transform: translateY(var(--float-y)) rotate(3deg); }
          50% { transform: translateY(0) rotate(0deg); }
          75% { transform: translateY(calc(var(--float-y) * -0.6)) rotate(-3deg); }
        }
        @keyframes card-fade-in {
          from { opacity: 0; transform: scale(0.6); }
          to { opacity: var(--card-opacity); transform: scale(1); }
        }
      `}</style>
      {CARD_STARS.map((card, i) => {
        const sizeConfig = CARD_SIZES[card.size]
        const Icon = card.icon
        const floatY = 10 + (i % 3) * 5

        return (
          <div
            key={`${card.label}-${i}`}
            className="absolute hidden sm:block"
            style={{
              left: `${card.x}%`,
              top: `${card.y}%`,
              opacity: card.opacity,
              "--float-y": `-${floatY}px`,
              "--card-opacity": card.opacity,
              animation: `card-fade-in 0.8s ${0.3 + card.delay * 0.15}s ease both, card-float ${card.duration}s ${card.delay}s ease-in-out infinite`,
              willChange: "transform",
            } as React.CSSProperties}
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
          </div>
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
  { name: "Apixaban", dose: "5", unit: "mg", frequency: "Twice daily", start: "Jan 15, 2025", end: null, image: "/images/medication/apixaban.jpeg" },
  { name: "Astatin", dose: "40", unit: "mg", frequency: "Twice daily", start: "Mar 8, 2024", end: "Dec 15, 2024", image: "/images/medication/astatin.webp" },
  { name: "Exforge", dose: "10", unit: "mg", frequency: "Once daily", start: "Jun 20, 2024", end: null, image: "/images/medication/exforge.webp" },
] as const

function ProductShowcase({ t }: { t: (key: string) => string }) {
  const sectionRef = useRef<HTMLElement>(null)
  const previewScrollRef = useRef<HTMLDivElement>(null)
  const spotlightRefs = useRef<(HTMLDivElement | null)[]>([])
  const headerRef = useRef(null)
  const isHeaderInView = useInView(headerRef, { once: true, margin: "-100px" })
  const { isRtl } = useLocale()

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
    { name: "MRI Brain", src: "/images/mri-preview.webp" },
    { name: "Chest X-Ray", src: "/images/xray-preview.webp" },
    { name: "CT Abdomen", src: "/images/abdominal-preview.webp" },
    { name: "Echo", src: "/images/echo-preview.webp" },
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
  }, [scrollStep, IMAGING_STUDIES.length])

  // Update active step and auto-scroll preview when page scroll changes
  useMotionValueEvent(activeStepRaw, "change", (v) => {
    const step = Math.max(0, Math.min(6, Math.floor(v)))
    setScrollStep(step)

    if (step === prevStepRef.current) return
    prevStepRef.current = step

    // Batch DOM reads/writes in the next animation frame to avoid forced reflows
    requestAnimationFrame(() => {
      const el = spotlightRefs.current[step]
      const container = previewScrollRef.current
      if (!el || !container) return
      const chromeHeight = 48
      const containerRect = container.getBoundingClientRect()
      const elRect = el.getBoundingClientRect()
      const scrollTop = container.scrollTop + elRect.top - containerRect.top - chromeHeight - 12
      container.scrollTo({ top: Math.max(0, scrollTop), behavior: "smooth" })
    })
  })

  // Spotlight helper: active section glows brightly, others fade out
  const spot = (idx: number) =>
    scrollStep === idx
      ? "ring-2 ring-foreground/30 shadow-[0_0_40px_-5px_hsl(var(--foreground)/0.25)] scale-[1.01]"
      : "opacity-[0.15]"

  return (
    <section ref={sectionRef} className="relative">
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
        @keyframes beam-sweep-rtl {
          from { -webkit-mask-position: -50% 0; mask-position: -50% 0; }
          to { -webkit-mask-position: 100% 0; mask-position: 100% 0; }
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

      {/* Persona intro */}
      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={isHeaderInView ? { opacity: 1, y: 0 } : {}}
        transition={{ duration: 0.5, delay: 0.3 }}
        className="text-center text-sm text-muted-foreground max-w-lg mx-auto -mt-6 mb-4 px-6"
      >
        {t("landing.persona.intro")}
      </motion.p>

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
                    <a
                      href="https://halaty.org/share/layla-demo"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg bg-background border max-w-md mx-auto transition-all duration-500 hover:border-foreground/40 ${
                        scrollStep === 6
                          ? "border-foreground/40 ring-2 ring-foreground/20 shadow-[0_0_20px_-5px_hsl(var(--foreground)/0.15)]"
                          : "border-border"
                      }`}
                    >
                      <IconExternalLink className="size-3 lg:size-3.5 text-muted-foreground shrink-0" />
                      <span className="text-[9px] lg:text-xs text-muted-foreground font-mono truncate">halaty.org/share/layla-demo</span>
                      <div className="hidden lg:flex ms-auto items-center gap-1 shrink-0">
                        <div className="size-1.5 rounded-full bg-green-500" />
                        <span className="text-[10px] text-green-600 dark:text-green-400 font-medium">Secure</span>
                      </div>
                    </a>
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
                          width={48}
                          height={48}
                          className="size-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold">{t("landing.sharedProfile.name")}</h3>
                        <p className="text-[10px] text-muted-foreground">{t("landing.sharedProfile.subtitle")}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 mb-3">
                      <div className="rounded-lg bg-muted/50 p-1.5 text-center">
                        <p className="text-[8px] text-muted-foreground uppercase">{t("landing.sharedProfile.blood")}</p>
                        <p className="text-[11px] font-semibold">O+</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-1.5 text-center">
                        <p className="text-[8px] text-muted-foreground uppercase">{t("landing.sharedProfile.height")}</p>
                        <p className="text-[11px] font-semibold">178cm</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-1.5 text-center">
                        <p className="text-[8px] text-muted-foreground uppercase">{t("landing.sharedProfile.weight")}</p>
                        <p className="text-[11px] font-semibold">82kg</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-1.5 text-center">
                        <p className="text-[8px] text-muted-foreground uppercase">{t("landing.sharedProfile.age")}</p>
                        <p className="text-[11px] font-semibold">42</p>
                      </div>
                    </div>
                    <div className="space-y-1.5 mb-3">
                      <div className="flex items-center gap-2">
                        <IconMail className="size-3 text-muted-foreground shrink-0" />
                        <span className="text-[10px] text-muted-foreground">abdulaziz.h@halaty.org</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <IconPhone className="size-3 text-muted-foreground shrink-0" />
                        <span className="text-[10px] text-muted-foreground">+966 55 XXX XXXX</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[9px] font-medium text-red-600 dark:text-red-400">
                        <IconAlertTriangle className="size-2.5" />
                        {t("landing.sharedProfile.penicillinAllergy")}
                      </span>
                      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[9px] font-medium text-amber-600 dark:text-amber-400">
                        {t("landing.sharedProfile.type2Diabetes")}
                      </span>
                      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[9px] font-medium text-amber-600 dark:text-amber-400">
                        {t("landing.sharedProfile.hypertension")}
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
                          height={48}
                          barWidth={2}
                          barGap={1.5}
                          barRadius={1.5}
                          barColor="hsl(var(--muted-foreground))"
                          showHandle={false}
                        />
                      </div>
                    </div>

                    {/* AI transcript — types out live as voice plays */}
                    <div className="mt-2 rounded-xl border border-border bg-card p-3">
                      <div className="flex items-center gap-1.5 mb-2">
                        <IconSparkles className="size-3 text-primary" />
                        <span className="text-[10px] font-medium text-primary">{t("landing.voiceTranscript.title")}</span>
                        {scrollStep === 1 && voiceTime > 0 && voiceTime < voiceDuration && (
                          <span className="ms-auto flex items-center gap-1">
                            <span className="size-1.5 rounded-full bg-primary animate-pulse" />
                            <span className="text-[9px] text-primary">{t("landing.voiceTranscript.live")}</span>
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] leading-relaxed text-foreground/80">
                        {(() => {
                          const fullText = t("landing.voiceTranscript.text")
                          const words = fullText.split(" ")
                          const progress = voiceTime / voiceDuration
                          const visibleCount = Math.floor(progress * words.length)
                          if (scrollStep !== 1 || voiceTime === 0) return <span className="text-muted-foreground/40 italic text-[10px]">{t("landing.voiceTranscript.placeholder")}</span>
                          return (
                            <>
                              <span>{words.slice(0, visibleCount).join(" ")}</span>
                              {visibleCount < words.length && (
                                <span className="inline-block w-[3px] h-3 bg-primary/60 animate-pulse ms-0.5 align-middle rounded-full" />
                              )}
                            </>
                          )
                        })()}
                      </p>
                    </div>
                  </div>

                  {/* S2: Medical Imaging — fills the full preview container */}
                  <div
                    ref={(el) => { spotlightRefs.current[2] = el }}
                    className={`flex flex-col rounded-2xl transition-all duration-500 cursor-default min-h-[calc(45vh-3.5rem)] lg:min-h-[calc(100vh-11rem)] ${spot(2)}`}
                  >
                    <div className="flex items-center gap-2 mb-2 shrink-0">
                      <IconRadioactive className="size-3.5 text-muted-foreground" />
                      <h4 className="text-xs font-semibold">{t("landing.sharedProfile.medicalImaging")}</h4>
                      <span className="text-[10px] text-muted-foreground ms-auto">4 {t("landing.sharedProfile.studiesAvailable")}</span>
                    </div>
                    <div className="flex flex-col flex-1 rounded-xl border border-border bg-black/95 overflow-hidden">
                      <div className="flex items-center gap-1 px-2.5 py-1.5 border-b border-white/10 bg-black/50 shrink-0">
                        {[IconZoomIn, IconZoomOut, IconAdjustments, IconGridDots].map((ToolIcon, idx) => (
                          <ToolIcon key={idx} className="size-3 text-white/40" />
                        ))}
                        <span className="text-[9px] text-white/30 ms-1.5">100%</span>
                      </div>
                      <div className="flex flex-1 min-h-0">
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
                        <div className="flex-1 bg-black relative flex items-center justify-center p-6">
                          {IMAGING_STUDIES.map((study, idx) => (
                            <img
                              key={study.name}
                              src={study.src}
                              alt={study.name}
                              width={400}
                              height={400}
                              loading="lazy"
                              className={`max-w-[80%] max-h-full rounded object-contain transition-opacity duration-500 ${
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
                    <div className="flex items-center gap-2 mb-3">
                      <IconFileText className="size-4 text-muted-foreground" />
                      <h4 className="text-sm font-semibold">{t("landing.sharedProfile.documentsReports")}</h4>
                      <span className="text-xs text-muted-foreground ms-auto">6 {t("landing.sharedProfile.files")}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.2fr] gap-0 rounded-xl border border-border bg-card overflow-hidden sm:min-h-[440px]">
                      {/* File list */}
                      <div className="flex flex-col divide-y divide-border sm:border-e sm:border-border">
                        {[
                          { nameKey: "bloodTestResults", meta: "3 pages · 240 KB", Icon: IconFileTypePdf, type: "PDF", active: true, bg: "bg-red-100 dark:bg-red-900/30", fg: "text-red-500 dark:text-red-400" },
                          { nameKey: "radiologyReport", meta: "2 pages · 180 KB", Icon: IconFileTypePdf, type: "PDF", active: false, bg: "bg-red-100 dark:bg-red-900/30", fg: "text-red-500 dark:text-red-400" },
                          { nameKey: "doctorNotes", meta: "1 page · 95 KB", Icon: IconFileText, type: "DOC", active: false, bg: "bg-blue-100 dark:bg-blue-900/30", fg: "text-blue-500 dark:text-blue-400" },
                          { nameKey: "prescription", meta: "1 page · 120 KB", Icon: IconFileTypePdf, type: "PDF", active: false, bg: "bg-red-100 dark:bg-red-900/30", fg: "text-red-500 dark:text-red-400" },
                          { nameKey: "xrayReport", meta: "5 pages · 3.1 MB", Icon: IconFileTypePdf, type: "PDF", active: false, bg: "bg-red-100 dark:bg-red-900/30", fg: "text-red-500 dark:text-red-400" },
                          { nameKey: "dischargeSummary", meta: "2 pages · 150 KB", Icon: IconFileTypePdf, type: "PDF", active: false, bg: "bg-red-100 dark:bg-red-900/30", fg: "text-red-500 dark:text-red-400" },
                        ].map((doc) => (
                          <div key={doc.nameKey} className={`flex items-center gap-2.5 px-3 py-2.5 sm:py-0 sm:flex-1 ${doc.active ? "bg-muted/60" : ""}`}>
                            <div className={`size-8 rounded-lg flex items-center justify-center shrink-0 ${doc.bg}`}>
                              <doc.Icon className={`size-4 ${doc.fg}`} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-[11px] font-medium truncate">{t(`landing.docFiles.${doc.nameKey}`)}</p>
                              <p className="text-[9px] text-muted-foreground">{doc.meta}</p>
                            </div>
                            <span className="text-[8px] font-medium text-muted-foreground/40 shrink-0">{doc.type}</span>
                          </div>
                        ))}
                      </div>
                      {/* Preview pane — Google Drive style paper preview (hidden on mobile) */}
                      <div className="hidden sm:flex flex-col">
                        {/* Reader toolbar */}
                        <div className="flex items-center justify-between border-b border-border px-2 py-1.5 bg-muted/40">
                          <div className="flex items-center gap-1">
                            <div className="size-4 rounded flex items-center justify-center hover:bg-muted">
                              <IconZoomOut className="size-2.5 text-muted-foreground" />
                            </div>
                            <span className="text-[8px] text-muted-foreground tabular-nums">100%</span>
                            <div className="size-4 rounded flex items-center justify-center hover:bg-muted">
                              <IconZoomIn className="size-2.5 text-muted-foreground" />
                            </div>
                          </div>
                          <span className="text-[8px] text-muted-foreground tabular-nums">1 / 3</span>
                        </div>
                        {/* PDF page — elevated paper on muted canvas */}
                        <div className="flex-1 overflow-hidden bg-muted/50 dark:bg-muted/20 p-4 flex items-start justify-center">
                          <div className="w-full bg-white dark:bg-zinc-900 rounded shadow-lg ring-1 ring-black/[0.05] dark:ring-white/[0.08] p-5 space-y-3 relative">
                            {/* Hospital logo + name */}
                            <div className="flex items-center gap-2.5">
                              <div className="size-7 rounded-md bg-sky-500/10 flex items-center justify-center">
                                <IconReportMedical className="size-4 text-sky-500" />
                              </div>
                              <div className="space-y-0.5 flex-1">
                                <div className="text-[9px] font-semibold text-foreground/80 tracking-wide">{t("landing.docPreview.hospital")}</div>
                                <div className="text-[7px] text-muted-foreground tracking-wide">{t("landing.docPreview.department")}</div>
                              </div>
                              <div className="text-[7px] text-muted-foreground text-end">
                                <div>{t("landing.docPreview.ref")}</div>
                                <div>{t("landing.docPreview.date")}</div>
                              </div>
                            </div>

                            <div className="h-px bg-border/60" />

                            {/* Patient info */}
                            <div className="flex gap-4 text-[8px]">
                              <div>
                                <span className="text-muted-foreground">{t("landing.docPreview.patient")}: </span>
                                <span className="font-medium">{t("landing.docPreview.patientName")}</span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">{t("landing.docPreview.mrn")}: </span>
                                <span className="font-medium">{t("landing.docPreview.mrnValue")}</span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">{t("landing.docPreview.dob")}: </span>
                                <span className="font-medium">{t("landing.docPreview.dobValue")}</span>
                              </div>
                            </div>

                            {/* Section: Complete Blood Count */}
                            <div>
                              <div className="text-[8px] font-semibold text-foreground/70 mb-1.5 uppercase tracking-wider">{t("landing.docPreview.cbc")}</div>
                              <div className="rounded border border-border/50 overflow-hidden text-[7px]">
                                <div className="grid grid-cols-[1fr_60px_60px_20px] gap-0 bg-muted/60 dark:bg-muted/30 px-2 py-1 font-medium text-muted-foreground">
                                  <span>{t("landing.docPreview.test")}</span><span>{t("landing.docPreview.result")}</span><span>{t("landing.docPreview.range")}</span><span></span>
                                </div>
                                {[
                                  { testKey: "hemoglobin", val: "14.2", range: "13.0–17.0", ok: true },
                                  { testKey: "wbc", val: "7.8", range: "4.0–11.0", ok: true },
                                  { testKey: "platelets", val: "245", range: "150–400", ok: true },
                                  { testKey: "rbc", val: "5.1", range: "4.5–5.5", ok: true },
                                ].map((row) => (
                                  <div key={row.testKey} className="grid grid-cols-[1fr_60px_60px_20px] gap-0 px-2 py-[3px] border-t border-border/30 items-center">
                                    <span className="text-foreground/70">{t(`landing.docPreview.${row.testKey}`)}</span>
                                    <span className="font-medium tabular-nums">{row.val}</span>
                                    <span className="text-muted-foreground tabular-nums">{row.range}</span>
                                    <div className="flex justify-center">
                                      <div className={`size-1.5 rounded-full ${row.ok ? "bg-emerald-500/50" : "bg-red-500/50"}`} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Section: Metabolic Panel */}
                            <div>
                              <div className="text-[8px] font-semibold text-foreground/70 mb-1.5 uppercase tracking-wider">{t("landing.docPreview.metabolic")}</div>
                              <div className="rounded border border-border/50 overflow-hidden text-[7px]">
                                <div className="grid grid-cols-[1fr_60px_60px_20px] gap-0 bg-muted/60 dark:bg-muted/30 px-2 py-1 font-medium text-muted-foreground">
                                  <span>{t("landing.docPreview.test")}</span><span>{t("landing.docPreview.result")}</span><span>{t("landing.docPreview.range")}</span><span></span>
                                </div>
                                {[
                                  { testKey: "glucoseFasting", val: "118", range: "70–100", ok: false },
                                  { testKey: "hba1c", val: "6.8%", range: "< 5.7%", ok: false },
                                  { testKey: "creatinine", val: "0.9", range: "0.7–1.3", ok: true },
                                  { testKey: "totalCholesterol", val: "195", range: "< 200", ok: true },
                                  { testKey: "hdl", val: "52", range: "> 40", ok: true },
                                ].map((row) => (
                                  <div key={row.testKey} className="grid grid-cols-[1fr_60px_60px_20px] gap-0 px-2 py-[3px] border-t border-border/30 items-center">
                                    <span className="text-foreground/70">{t(`landing.docPreview.${row.testKey}`)}</span>
                                    <span className={`font-medium tabular-nums ${!row.ok ? "text-red-500 dark:text-red-400" : ""}`}>{row.val}</span>
                                    <span className="text-muted-foreground tabular-nums">{row.range}</span>
                                    <div className="flex justify-center">
                                      <div className={`size-1.5 rounded-full ${row.ok ? "bg-emerald-500/50" : "bg-red-500/50"}`} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Footer */}
                            <div className="pt-1.5 border-t border-border/40 flex items-end justify-between text-[7px] text-muted-foreground">
                              <div>
                                <div>{t("landing.docPreview.doctor")}</div>
                                <div className="text-[6px]">{t("landing.docPreview.specialty")}</div>
                              </div>
                              <div className="flex items-center gap-1">
                                <div className="size-1.5 rounded-full bg-emerald-500/40" />
                                <span className="text-[6px]">{t("landing.docPreview.verified")}</span>
                              </div>
                            </div>

                            {/* Soft bottom fade */}
                            <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white/90 dark:from-zinc-900/90 to-transparent rounded-b pointer-events-none" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* S4: Medications */}
                  <div
                    ref={(el) => { spotlightRefs.current[4] = el }}
                    className={`rounded-2xl transition-all duration-500 cursor-default ${spot(4)}`}
                  >
                    <div className="flex items-center gap-2 mb-3">
                      <IconPill className="size-4 text-muted-foreground" />
                      <h4 className="text-sm font-semibold">{t("medications.title")}</h4>
                      <span className="text-xs text-muted-foreground ms-auto">3 {t("landing.medTable.medications")}</span>
                    </div>
                    <div className="rounded-xl border border-border bg-card overflow-hidden flex flex-col">
                      {/* Row 1: Medication image preview (desktop only) */}
                      <div className="hidden sm:flex bg-muted/50 dark:bg-muted/20 p-5 items-center justify-center border-b border-border relative overflow-hidden h-[200px]">
                        {PREVIEW_MEDICATIONS.map((med, idx) => (
                          <div
                            key={med.name}
                            className={`absolute inset-0 flex items-center justify-center p-5 transition-all duration-500 ${
                              idx === 0 ? "opacity-100" : "opacity-0"
                            }`}
                            data-med-preview={idx}
                          >
                            <div className="relative size-40 rounded-2xl bg-white dark:bg-zinc-900 shadow-lg ring-1 ring-black/[0.05] dark:ring-white/[0.08] overflow-hidden p-3 flex items-center justify-center">
                              <Image
                                src={med.image}
                                alt={med.name}
                                width={128}
                                height={128}
                                className="max-w-full max-h-full object-contain rounded-lg"
                                loading="lazy"
                                quality={80}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Row 2: Medication cards (mobile) */}
                      <div className="sm:hidden divide-y divide-border">
                        {PREVIEW_MEDICATIONS.map((med, idx) => (
                          <div key={med.name} className={`flex items-center gap-3 px-3 py-2.5 ${idx === 0 ? "bg-muted/60" : ""}`}>
                            <div className="size-9 rounded-lg bg-muted overflow-hidden shrink-0 ring-1 ring-border/50">
                              <Image src={med.image} alt={med.name} width={36} height={36} className="size-full object-cover" loading="lazy" quality={80} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium truncate">{med.name.toLowerCase()}</p>
                              <p className="text-[10px] text-muted-foreground">
                                {med.dose} {med.unit} · {med.frequency}
                              </p>
                            </div>
                            {med.end ? (
                              <span className="text-[9px] text-muted-foreground shrink-0">{med.end}</span>
                            ) : (
                              <span className="text-[9px] border border-border text-muted-foreground px-1.5 py-0.5 rounded-md font-medium shrink-0">{t("landing.medTable.ongoing")}</span>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Row 2: Medication table (desktop) */}
                      <table className="hidden sm:table w-full text-xs">
                        <thead>
                          <tr className="border-b border-border bg-muted/30">
                            <th className="text-start text-muted-foreground font-medium px-3 py-2">{t("landing.medTable.medication")}</th>
                            <th className="text-start text-muted-foreground font-medium px-3 py-2">{t("landing.medTable.dosage")}</th>
                            <th className="text-start text-muted-foreground font-medium px-3 py-2">{t("landing.medTable.frequency")}</th>
                            <th className="text-start text-muted-foreground font-medium px-3 py-2">{t("landing.medTable.start")}</th>
                            <th className="text-start text-muted-foreground font-medium px-3 py-2">{t("landing.medTable.end")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {PREVIEW_MEDICATIONS.map((med, idx) => (
                            <tr
                              key={med.name}
                              className={`transition-colors ${idx === 0 ? "bg-muted/60" : "hover:bg-muted/30"}`}
                              onMouseEnter={(e) => {
                                // Show this med's preview image
                                const section = e.currentTarget.closest("[class*=rounded-2xl]")
                                if (!section) return
                                section.querySelectorAll<HTMLElement>("[data-med-preview]").forEach((el) => {
                                  el.style.opacity = el.dataset.medPreview === String(idx) ? "1" : "0"
                                })
                                // Highlight this row, dim others
                                section.querySelectorAll<HTMLElement>("tbody tr").forEach((tr, i) => {
                                  tr.classList.toggle("bg-muted/60", i === idx)
                                  tr.classList.toggle("hover:bg-muted/30", i !== idx)
                                })
                              }}
                            >
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-3">
                                  <div className="size-9 rounded-lg bg-muted overflow-hidden shrink-0 ring-1 ring-border/50">
                                    <Image src={med.image} alt={med.name} width={36} height={36} className="size-full object-cover" loading="lazy" quality={80} />
                                  </div>
                                  <span className="font-medium">{med.name.toLowerCase()}</span>
                                </div>
                              </td>
                              <td className="px-3 py-2.5">
                                <span className="font-semibold tabular-nums">{med.dose}</span>
                                <span className="text-muted-foreground ms-0.5">{med.unit}</span>
                              </td>
                              <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">{med.frequency}</td>
                              <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">{med.start}</td>
                              <td className="px-3 py-2.5">
                                {med.end ? (
                                  <span className="text-muted-foreground whitespace-nowrap">{med.end}</span>
                                ) : (
                                  <span className="text-[10px] border border-border text-muted-foreground px-1.5 py-0.5 rounded-md font-medium">{t("landing.medTable.ongoing")}</span>
                                )}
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
                    <div className="flex items-center gap-2 mb-3">
                      <IconSparkles className="size-4 text-muted-foreground" />
                      <h4 className="text-sm font-semibold">{t("landing.labResults.title")}</h4>
                      <span className="text-[10px] bg-foreground/10 text-foreground/60 px-1.5 py-0.5 rounded-full font-medium ms-1">AI</span>
                    </div>

                    <HealthAIShowcase t={t} />
                  </div>

                </div>
              </div>

              {/* Floating badge — desktop only (absolute positioned) */}
              <div
                className={`hidden lg:flex absolute -bottom-5 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 items-center gap-2 px-4 py-2 rounded-full bg-foreground text-background text-sm font-medium shadow-xl transition-all duration-500 whitespace-nowrap ${
                  scrollStep === 6 ? "ring-2 ring-foreground/40 scale-110 shadow-[0_0_40px_-5px_hsl(var(--foreground)/0.3)]" : ""
                }`}
              >
                <IconWorld className="size-4" />
                <span>{t("landing.sharedProfile.doctorsWorldwide")}</span>
              </div>

              {/* Mobile: progress dots + step info + badge */}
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
                {/* Mobile badge */}
                <div className="flex justify-center mt-3">
                  <div
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-foreground text-background text-xs font-medium shadow-lg transition-all duration-500 whitespace-nowrap ${
                      scrollStep === 6 ? "ring-2 ring-foreground/40 scale-110 shadow-[0_0_40px_-5px_hsl(var(--foreground)/0.3)]" : ""
                    }`}
                  >
                    <IconWorld className="size-3.5" />
                    <span>{t("landing.sharedProfile.doctorsWorldwide")}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── Timeline (invisible scroll spacers on mobile, left column on desktop) ── */}
          <div className="lg:order-1 relative lg:pt-[120px] overflow-visible">
            {/* Background line - desktop only */}
            <div className="hidden lg:block absolute start-6 top-[120px] bottom-0 w-[2px] bg-border/50" />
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
                          maskImage: `linear-gradient(to ${isRtl ? "left" : "right"}, black 0%, black 65%, transparent 100%)`,
                          WebkitMaskImage: `linear-gradient(to ${isRtl ? "left" : "right"}, black 0%, black 65%, transparent 100%)`,
                          maskSize: "200% 100%",
                          WebkitMaskSize: "200% 100%",
                          maskRepeat: "no-repeat",
                          WebkitMaskRepeat: "no-repeat",
                          animation: isActive ? `${isRtl ? "beam-sweep-rtl" : "beam-sweep"} 2s ease-out forwards` : "none",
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
// CTA SECTION
// ============================================================================

function CTASection({
  t,
  ctaHref,
  isAuthenticated,
}: {
  t: (key: string) => string
  ctaHref: string
  isAuthenticated: boolean
}) {
  const { locale } = useLocale()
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
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" className="h-12 px-8" asChild>
            <Link href={ctaHref} {...(ctaHref === "/demo" && NEW_TAB)}>
              {isAuthenticated
                ? t("landing.cta.dashboardButton")
                : t(isDemoMode() ? "demo.try" : "landing.cta.button")}
              <IconArrowRight className="ms-2 size-4 rtl:rotate-180" />
            </Link>
          </Button>
          <Button size="lg" variant="outline" className="h-12 px-8" asChild>
            <a href={SOURCE_URL} {...NEW_TAB}>
              <IconBrandGithub className="me-2 size-5" />
              {t("landing.cta.github")}
            </a>
          </Button>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">
          {t("landing.cta.commercial")}{" "}
          <Link href={localizedHref(locale, "/contact")} {...NEW_TAB} className="font-medium text-foreground underline underline-offset-4">
            {t("landing.cta.contactMe")}
          </Link>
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
        : `/auth/callback?code=${code}`
      router.replace(callbackUrl)
    }
  }, [searchParams, router])

  return null
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function LandingPage({ demoMode = false }: { demoMode?: boolean }) {
  const { t } = useLocale()
  const { scrollYProgress, scrollY } = useScroll()
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 100, damping: 30 })
  const [isScrolled, setIsScrolled] = useState(false)
  const [showShader, setShowShader] = useState(false)
  const { ctaHref, isAuthenticated } = usePublicCta()

  // Defer heavy WebGL shader until browser is idle — and only if the device
  // can actually create a WebGL context. On WebGL-unavailable/blocklisted
  // devices we keep the CSS fallback and never mount <Canvas>, which avoids
  // the "Error creating WebGL context" crash entirely.
  useEffect(() => {
    const cb = () => {
      if (isWebGLAvailable()) setShowShader(true)
    }
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(cb, { timeout: 2000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = setTimeout(cb, 100)
    return () => clearTimeout(id)
  }, [])

  useMotionValueEvent(scrollY, "change", (v) => setIsScrolled(v > 50))

  return (
    <div className="min-h-screen bg-background">
      {/* Auth callback handler (wrapped in Suspense for SSR) */}
      <Suspense fallback={null}>
        <AuthCallbackHandler />
      </Suspense>

      {/* Progress bar */}
      <motion.div
        style={{ scaleX: smoothProgress }}
        className="fixed top-0 start-0 end-0 h-[2px] bg-foreground/50 origin-start z-50"
      />

      <PublicSiteNav
        ctaHref={ctaHref}
        isAuthenticated={isAuthenticated}
        transparentUntilScrolled
        isScrolled={isScrolled}
      />

      {/* Hero Section with Dot Shader */}
      <section className="relative min-h-svh flex flex-col items-center justify-center px-6 overflow-hidden">
        {/* Shader background — deferred until idle, CSS fallback shows instantly */}
        <div className="absolute inset-0">
          {showShader ? (
            <Sentry.ErrorBoundary fallback={<DotPatternFallback />}>
              <DotScreenShader />
            </Sentry.ErrorBoundary>
          ) : (
            <DotPatternFallback />
          )}
        </div>
        {/* Bottom fade — shader blends into page background */}
        <div className="absolute inset-x-0 bottom-0 h-[40vh] bg-gradient-to-t from-background via-background/80 to-transparent pointer-events-none z-[1]" />

        {/* Hero content */}
        <div className="relative z-10 max-w-4xl mx-auto text-center pointer-events-none">
          <h1
            className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-semibold tracking-tight leading-[1.1] mb-6 text-foreground"
          >
            {t("landing.hero.title")}<br />
            <span className="text-muted-foreground">{t("landing.hero.titleHighlight")}</span>
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="text-lg max-w-2xl mx-auto mb-8 text-muted-foreground"
          >
            {t("landing.hero.description")}
          </motion.p>

          {demoMode && (
            <div className="mb-8">
              {/* A plain link: prefetching this page would be wasted work. */}
              <Button size="lg" className="pointer-events-auto" asChild>
                <a href="/demo" {...NEW_TAB}>{t("demo.try")}</a>
              </Button>
              <p className="mt-3 text-sm text-muted-foreground">{t("demo.tryHint")}</p>
            </div>
          )}

          <motion.button
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            onClick={() => window.scrollTo({ top: window.innerHeight, behavior: "smooth" })}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors pointer-events-auto cursor-pointer"
          >
            {t("landing.hero.cta")} &darr;
          </motion.button>
        </div>
      </section>

      {/* Section 2: Problem — why your records are a mess */}
      <ProblemSection t={t} />

      {/* Section 3: Solution — the bridge */}
      <SolutionSection t={t} />

      {/* Section 4: Product Showcase — timeline + spotlight preview */}
      <div className="relative">
        <ProductShowcase t={t} />
        <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-background to-transparent pointer-events-none z-10" />
      </div>

      {/* Section 3: Feature Grid */}
      <FeatureSection t={t} />

      <FaqSection t={t} />

      {/* CTA */}
      <CTASection t={t} ctaHref={ctaHref} isAuthenticated={isAuthenticated} />

      <SiteFooter />
    </div>
  )
}
