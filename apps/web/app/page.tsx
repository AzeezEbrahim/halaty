"use client"

import { useEffect, useRef, useState, Suspense } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import Link from "next/link"
import { motion, useScroll, useSpring, useInView } from "framer-motion"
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
  IconDownload,
  IconExternalLink,
  IconZoomIn,
  IconZoomOut,
  IconAdjustments,
  IconGridDots,
  IconChevronLeft,
  IconChevronRight,
  IconFlask,
  IconMicrophone,
  IconPlayerPlayFilled,
  IconPlayerPauseFilled,
} from "@tabler/icons-react"
import { LanguageSwitcher } from "@/components/language-switcher"
import { ThemeToggle } from "@/components/theme-toggle"
import { useLocale } from "@/components/providers/locale-provider"
import { AudioScrubber } from "@/components/shared/waveform"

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
// DICOM VIEWER - Medical imaging viewer mockup
// ============================================================================

function DicomViewer({ isInView, t }: { isInView: boolean; t: (key: string) => string }) {
  const [selectedScan, setSelectedScan] = useState(0)
  const [zoom, setZoom] = useState(100)
  const [windowLevel, setWindowLevel] = useState(50)

  const scans = [
    { name: "Chest X-Ray", date: "Jan 15, 2026", series: "AP View" },
    { name: "MRI Brain", date: "Dec 20, 2025", series: "T2 Axial" },
    { name: "CT Abdomen", date: "Nov 10, 2025", series: "Contrast" },
    { name: "Echo", date: "Oct 5, 2025", series: "4 Chamber" },
  ] as const

  const currentScan = scans[selectedScan] ?? scans[0]

  return (
    <div className="rounded-xl border border-border bg-black/95 overflow-hidden">
      {/* Viewer Toolbar */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 bg-black/50">
        <div className="flex items-center gap-1">
          {[IconZoomIn, IconZoomOut, IconAdjustments, IconGridDots].map((Icon, i) => (
            <button
              key={i}
              className="p-1.5 rounded hover:bg-white/10 transition-colors"
              onClick={() => i === 0 ? setZoom(z => Math.min(z + 25, 200)) : i === 1 ? setZoom(z => Math.max(z - 25, 50)) : null}
            >
              <Icon className="size-4 text-white/60" />
            </button>
          ))}
          <span className="text-[10px] text-white/40 ms-2">{zoom}%</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-white/40">W/L: {windowLevel}</span>
          <input
            type="range"
            min="0"
            max="100"
            value={windowLevel}
            onChange={(e) => setWindowLevel(Number(e.target.value))}
            className="w-16 h-1 bg-white/20 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-2 [&::-webkit-slider-thumb]:h-2 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full"
          />
        </div>
      </div>

      <div className="flex">
        {/* Scan List */}
        <div className="w-32 border-e border-white/10 bg-black/30 p-2 space-y-1">
          {scans.map((scan, i) => (
            <motion.button
              key={scan.name}
              initial={{ opacity: 0, x: -20 }}
              animate={isInView ? { opacity: 1, x: 0 } : {}}
              transition={{ delay: 0.3 + i * 0.1 }}
              onClick={() => setSelectedScan(i)}
              className={`w-full text-start p-2 rounded-lg transition-all ${
                selectedScan === i
                  ? "bg-white/10 ring-1 ring-white/20"
                  : "hover:bg-white/5"
              }`}
            >
              <div className="aspect-square rounded bg-white/5 mb-1.5 flex items-center justify-center">
                <IconRadioactive className="size-6 text-white/30" />
              </div>
              <p className="text-[10px] text-white/80 font-medium truncate">{scan.name}</p>
              <p className="text-[8px] text-white/40">{scan.series}</p>
            </motion.button>
          ))}
        </div>

        {/* Main Viewer */}
        <div className="flex-1 relative aspect-square bg-black flex items-center justify-center">
          {/* Grid overlay */}
          <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:20px_20px]" />

          {/* Scan image placeholder */}
          <motion.div
            key={selectedScan}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="relative"
            style={{ transform: `scale(${zoom / 100})` }}
          >
            <div
              className="w-48 h-48 rounded-lg flex items-center justify-center"
              style={{
                background: `radial-gradient(circle, rgba(255,255,255,${0.05 + windowLevel * 0.002}) 0%, rgba(0,0,0,0.5) 100%)`,
              }}
            >
              <IconRadioactive
                className="size-24"
                style={{ color: `rgba(255,255,255,${0.2 + windowLevel * 0.005})` }}
                strokeWidth={0.5}
              />
            </div>
          </motion.div>

          {/* Info overlay */}
          <div className="absolute top-2 start-2 text-[9px] text-white/50 font-mono space-y-0.5">
            <p>{t("landing.dicomViewer.patient")}: Ahmed Mansour</p>
            <p>{t("landing.dicomViewer.study")}: {currentScan.name}</p>
            <p>{t("landing.dicomViewer.date")}: {currentScan.date}</p>
          </div>

          {/* Navigation */}
          <div className="absolute bottom-2 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 flex items-center gap-2">
            <button className="p-1 rounded bg-white/10 hover:bg-white/20 transition-colors">
              <IconChevronLeft className="size-4 text-white/60 rtl:rotate-180" />
            </button>
            <span className="text-[10px] text-white/50">1 / 24</span>
            <button className="p-1 rounded bg-white/10 hover:bg-white/20 transition-colors">
              <IconChevronRight className="size-4 text-white/60 rtl:rotate-180" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// DOCUMENT VIEWER - Scrollable documents preview
// ============================================================================

function DocumentViewer({ isInView, t }: { isInView: boolean; t: (key: string) => string }) {
  const [selectedDoc, setSelectedDoc] = useState(0)

  const documents = [
    { name: "Blood Test Results", date: "Jan 15, 2026", pages: 3, type: "Lab Report" },
    { name: "Radiology Report", date: "Jan 10, 2026", pages: 2, type: "Imaging" },
    { name: "Prescription", date: "Jan 8, 2026", pages: 1, type: "Rx" },
    { name: "Discharge Summary", date: "Dec 28, 2025", pages: 5, type: "Hospital" },
  ] as const

  const currentDoc = documents[selectedDoc] ?? documents[0]

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex">
        {/* Document List */}
        <div className="w-48 border-e border-border bg-muted/30 p-3 space-y-2">
          <p className="text-xs font-medium text-muted-foreground mb-3">{t("landing.documentViewer.documents")}</p>
          {documents.map((doc, i) => (
            <motion.button
              key={doc.name}
              initial={{ opacity: 0, x: -20 }}
              animate={isInView ? { opacity: 1, x: 0 } : {}}
              transition={{ delay: 0.3 + i * 0.1 }}
              onClick={() => setSelectedDoc(i)}
              className={`w-full text-start p-2.5 rounded-lg transition-all flex items-start gap-2.5 ${
                selectedDoc === i
                  ? "bg-background border border-border shadow-sm"
                  : "hover:bg-background/50"
              }`}
            >
              <div className="size-8 rounded bg-red-500/10 flex items-center justify-center flex-shrink-0">
                <IconFileTypePdf className="size-4 text-red-500" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium truncate">{doc.name}</p>
                <p className="text-[10px] text-muted-foreground">{doc.pages} {t("landing.documentViewer.pages")}</p>
              </div>
            </motion.button>
          ))}
        </div>

        {/* Document Preview */}
        <div className="flex-1 p-4 bg-muted/10">
          <motion.div
            key={selectedDoc}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            {/* Document header */}
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h4 className="text-sm font-semibold">{currentDoc.name}</h4>
                <p className="text-xs text-muted-foreground">{currentDoc.date}</p>
              </div>
              <Button variant="outline" size="sm">
                <IconDownload className="size-3.5 me-1.5" />
                {t("landing.documentViewer.download")}
              </Button>
            </div>

            {/* Scrollable preview */}
            <div className="h-64 overflow-y-auto rounded-lg bg-white dark:bg-white/5 p-4 space-y-3">
              {/* Mock document content */}
              <div className="space-y-2">
                <div className="h-3 bg-foreground/10 rounded w-3/4" />
                <div className="h-3 bg-foreground/10 rounded w-1/2" />
              </div>
              <div className="border-t border-foreground/5 pt-3 space-y-2">
                <div className="h-2.5 bg-foreground/5 rounded w-full" />
                <div className="h-2.5 bg-foreground/5 rounded w-5/6" />
                <div className="h-2.5 bg-foreground/5 rounded w-4/5" />
                <div className="h-2.5 bg-foreground/5 rounded w-full" />
                <div className="h-2.5 bg-foreground/5 rounded w-3/4" />
              </div>
              <div className="border-t border-foreground/5 pt-3">
                <div className="grid grid-cols-3 gap-2">
                  {[1,2,3].map(i => (
                    <div key={i} className="aspect-square rounded bg-foreground/5" />
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <div className="h-2.5 bg-foreground/5 rounded w-full" />
                <div className="h-2.5 bg-foreground/5 rounded w-2/3" />
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// VOICE NOTE PLAYER - Audio recording from patient
// ============================================================================

const SPEED_OPTIONS = [0.5, 1, 1.5, 2] as const

// Fake waveform shaped like real speech: silence → talking → pause → talking → fade
// prettier-ignore
const VOICE_WAVEFORM = [
  // ~silence, mic picks up (0-7)
  0.03, 0.04, 0.05, 0.04, 0.06, 0.05, 0.07, 0.06,
  // clears throat / starts speaking (8-15)
  0.12, 0.18, 0.30, 0.45, 0.52, 0.48, 0.55, 0.60,
  // first sentence, animated (16-31)
  0.65, 0.72, 0.58, 0.70, 0.80, 0.75, 0.68, 0.82,
  0.78, 0.65, 0.72, 0.85, 0.90, 0.78, 0.70, 0.62,
  // brief breath pause (32-35)
  0.20, 0.12, 0.10, 0.15,
  // second sentence, louder/emotional (36-51)
  0.40, 0.55, 0.70, 0.82, 0.88, 0.92, 0.85, 0.95,
  0.90, 0.88, 0.78, 0.85, 0.80, 0.72, 0.68, 0.60,
  // thinking pause (52-55)
  0.15, 0.08, 0.10, 0.12,
  // third sentence, calmer (56-71)
  0.35, 0.48, 0.55, 0.62, 0.58, 0.65, 0.60, 0.55,
  0.52, 0.58, 0.62, 0.55, 0.50, 0.48, 0.42, 0.38,
  // short pause (72-74)
  0.10, 0.08, 0.12,
  // wrapping up (75-87)
  0.30, 0.42, 0.50, 0.55, 0.60, 0.52, 0.48, 0.55,
  0.50, 0.45, 0.40, 0.35, 0.30,
  // trailing off / goodbye (88-99)
  0.22, 0.18, 0.15, 0.12, 0.10, 0.08,
  0.06, 0.05, 0.04, 0.03, 0.03, 0.02,
]

function VoiceNotePlayer({ isInView, t }: { isInView: boolean; t: (key: string) => string }) {
  const [isPlaying, setIsPlaying] = useState(true)
  const [progress, setProgress] = useState(0)
  const [speed, setSpeed] = useState(1)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const speedRef = useRef(speed)
  const totalDuration = 47

  speedRef.current = speed

  const startPlayback = () => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    intervalRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= totalDuration) {
          if (intervalRef.current) clearInterval(intervalRef.current)
          setIsPlaying(false)
          return 0
        }
        return prev + 0.015 * speedRef.current
      })
    }, 50)
  }

  const togglePlay = () => {
    if (isPlaying) {
      if (intervalRef.current) clearInterval(intervalRef.current)
      setIsPlaying(false)
    } else {
      setIsPlaying(true)
      startPlayback()
    }
  }

  const [showSpeedPicker, setShowSpeedPicker] = useState(false)

  const pickSpeed = (s: number) => {
    setSpeed(s)
    setShowSpeedPicker(false)
    if (isPlaying) startPlayback()
  }

  // Auto-play when visible
  useEffect(() => {
    if (isInView && isPlaying) {
      startPlayback()
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInView])

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, "0")}`

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={isInView ? { opacity: 1, y: 0 } : {}}
        transition={{ delay: 0.35 }}
        className="p-4 space-y-3"
      >
        <div className="flex items-center gap-3">
          <button
            onClick={togglePlay}
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform hover:scale-105 active:scale-95"
          >
            {isPlaying ? (
              <IconPlayerPauseFilled className="size-4" />
            ) : (
              <IconPlayerPlayFilled className="size-4" />
            )}
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{t("landing.sharedProfile.voiceNoteTitle")}</p>
            <p className="text-xs text-muted-foreground">Jan 20, 2026 &bull; 0:47</p>
          </div>
          <div className="shrink-0">
            {showSpeedPicker ? (
              <div className="flex items-center gap-0.5 rounded-full border border-border bg-muted/50 p-0.5">
                {SPEED_OPTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => pickSpeed(s)}
                    className={`rounded-full px-2 py-0.5 text-xs tabular-nums font-medium transition-all ${
                      s === speed
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            ) : (
              <button
                onClick={() => setShowSpeedPicker(true)}
                className="rounded-md border border-border px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {speed}x
              </button>
            )}
          </div>
          <div className="text-xs tabular-nums text-muted-foreground shrink-0">
            {formatTime(progress)} / 0:47
          </div>
        </div>

        <AudioScrubber
          data={VOICE_WAVEFORM}
          currentTime={progress}
          duration={totalDuration}
          onSeek={(time) => {
            setProgress(time)
            if (!isPlaying) {
              setIsPlaying(true)
              startPlayback()
            }
          }}
          height={40}
          barWidth={3}
          barGap={2}
          barRadius={2}
          barColor="hsl(var(--muted-foreground))"
          showHandle={isPlaying || progress > 0}
        />
      </motion.div>
    </div>
  )
}

// ============================================================================
// LAB RESULTS - Latest lab results display
// ============================================================================

function LabResults({ isInView, t }: { isInView: boolean; t: (key: string) => string }) {
  const results = [
    { name: "Hemoglobin", value: "14.2", unit: "g/dL", status: "normal", range: "13.5-17.5" },
    { name: "Glucose (Fasting)", value: "98", unit: "mg/dL", status: "normal", range: "70-100" },
    { name: "Cholesterol", value: "215", unit: "mg/dL", status: "high", range: "<200" },
    { name: "Creatinine", value: "1.1", unit: "mg/dL", status: "normal", range: "0.7-1.3" },
    { name: "TSH", value: "2.4", unit: "mIU/L", status: "normal", range: "0.4-4.0" },
    { name: "Vitamin D", value: "28", unit: "ng/mL", status: "low", range: "30-100" },
  ]

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="p-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <IconFlask className="size-4 text-muted-foreground" />
          <h4 className="text-sm font-semibold">{t("landing.labResults.title")}</h4>
        </div>
        <span className="text-xs text-muted-foreground">Jan 15, 2026</span>
      </div>
      <div className="p-4">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {results.map((result, i) => (
            <motion.div
              key={result.name}
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ delay: 0.3 + i * 0.05 }}
              className="p-3 rounded-lg bg-muted/30 border border-border"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider">{result.name}</span>
                <span className={`text-[8px] px-1.5 py-0.5 rounded-full font-medium ${
                  result.status === "normal"
                    ? "bg-green-500/10 text-green-600 dark:text-green-400"
                    : result.status === "high"
                    ? "bg-red-500/10 text-red-600 dark:text-red-400"
                    : "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400"
                }`}>
                  {t(`landing.labResults.${result.status}`)}
                </span>
              </div>
              <p className="text-xl font-semibold">
                {result.value}
                <span className="text-xs text-muted-foreground ms-1">{result.unit}</span>
              </p>
              <p className="text-[9px] text-muted-foreground">{t("landing.labResults.ref")}: {result.range}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// SHARED PROFILE PREVIEW - Complete medical case study view
// ============================================================================

function SharedProfilePreview({ t }: { t: (key: string) => string }) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-100px" })

  return (
    <section ref={ref} className="py-24 px-6 bg-muted/30">
      <div className="max-w-6xl mx-auto">
        {/* Browser Mockup */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="relative"
        >
          <div className="rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            {/* Browser Header */}
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-muted/50">
              <div className="flex items-center gap-1.5">
                <div className="size-3 rounded-full bg-foreground/20" />
                <div className="size-3 rounded-full bg-foreground/20" />
                <div className="size-3 rounded-full bg-foreground/20" />
              </div>
              <div className="flex-1 mx-4">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-background border border-border max-w-md mx-auto">
                  <IconExternalLink className="size-3.5 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground font-mono">hlty.co/share/ahmed-772</span>
                  <div className="ms-auto flex items-center gap-1">
                    <div className="size-1.5 rounded-full bg-green-500" />
                    <span className="text-[10px] text-green-600 dark:text-green-400 font-medium">Secure</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-6 md:p-8 space-y-6">

              {/* === SECTION 1: Personal Information === */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ delay: 0.2 }}
                className="p-5 rounded-2xl border border-border bg-foreground/[0.02]"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="flex items-center gap-4">
                    <div className="size-16 md:size-20 rounded-2xl overflow-hidden border border-border">
                      <img
                        src="https://api.dicebear.com/9.x/lorelei/svg?seed=Ahmed"
                        alt="Ahmed Mansour"
                        className="size-full object-cover"
                      />
                    </div>
                    <div>
                      <h3 className="text-xl font-semibold">Ahmed Mansour</h3>
                      <p className="text-sm text-muted-foreground">Male, 42 years old &bull; ID: 772-001</p>
                      <div className="flex items-center gap-4 mt-2">
                        <span className="text-xs"><strong>Blood:</strong> O+</span>
                        <span className="text-xs"><strong>Weight:</strong> 82 kg</span>
                        <span className="text-xs"><strong>Height:</strong> 178 cm</span>
                        <span className="text-xs text-red-500"><strong>Allergy:</strong> Penicillin</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm">
                      <IconDownload className="size-4 me-1.5" />
                      {t("landing.sharedProfile.downloadReport")}
                    </Button>
                    <Button size="sm">
                      <IconShare2 className="size-4 me-1.5" />
                      {t("landing.sharedProfile.share")}
                    </Button>
                  </div>
                </div>
              </motion.div>

              {/* === SECTION 2: Voice Notes === */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ delay: 0.3 }}
                className="space-y-3"
              >
                <div className="flex items-center gap-2">
                  <IconMicrophone className="size-4 text-muted-foreground" />
                  <h4 className="text-sm font-semibold">{t("landing.sharedProfile.voiceNotes")}</h4>
                  <span className="text-xs text-muted-foreground ms-auto">1 {t("landing.sharedProfile.recording")}</span>
                </div>
                <VoiceNotePlayer isInView={isInView} t={t} />
              </motion.div>

              {/* === SECTION 3: Medical Imaging Viewer === */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ delay: 0.4 }}
                className="space-y-3"
              >
                <div className="flex items-center gap-2">
                  <IconRadioactive className="size-4 text-muted-foreground" />
                  <h4 className="text-sm font-semibold">{t("landing.sharedProfile.medicalImaging")}</h4>
                  <span className="text-xs text-muted-foreground ms-auto">4 {t("landing.sharedProfile.studiesAvailable")}</span>
                </div>
                <DicomViewer isInView={isInView} t={t} />
              </motion.div>

              {/* === SECTION 4: Documents & Reports === */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ delay: 0.5 }}
                className="space-y-3"
              >
                <div className="flex items-center gap-2">
                  <IconFileText className="size-4 text-muted-foreground" />
                  <h4 className="text-sm font-semibold">{t("landing.sharedProfile.documentsReports")}</h4>
                  <span className="text-xs text-muted-foreground ms-auto">4 {t("landing.sharedProfile.files")}</span>
                </div>
                <DocumentViewer isInView={isInView} t={t} />
              </motion.div>

              {/* === SECTION 5: Lab Results === */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ delay: 0.6 }}
              >
                <LabResults isInView={isInView} t={t} />
              </motion.div>

            </div>
          </div>

          {/* Floating badge */}
          <motion.div
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={isInView ? { opacity: 1, scale: 1, y: 0 } : {}}
            transition={{ delay: 0.8, type: "spring" }}
            className="absolute -bottom-6 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 flex items-center gap-2 px-4 py-2 rounded-full bg-foreground text-background text-sm font-medium shadow-xl"
          >
            <IconWorld className="size-4" />
            <span>{t("landing.sharedProfile.doctorsWorldwide")}</span>
          </motion.div>
        </motion.div>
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
            className="col-span-2 row-span-2 rounded-2xl border border-border bg-card p-6 flex flex-col justify-between hover:border-foreground/20 transition-all hover:shadow-lg group"
          >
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
          </motion.div>

          {/* AI Insights - Medium */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.2 }}
            className="col-span-1 row-span-1 rounded-2xl border border-border bg-card p-5 hover:border-foreground/20 transition-all hover:shadow-lg"
          >
            <IconSparkles className="size-8 text-foreground/60 mb-3" />
            <h3 className="font-semibold mb-1">{t("landing.bento.aiInsights.title")}</h3>
            <p className="text-xs text-muted-foreground">{t("landing.bento.aiInsights.description")}</p>
          </motion.div>

          {/* Share - Medium */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.3 }}
            className="col-span-1 row-span-1 rounded-2xl border border-border bg-card p-5 hover:border-foreground/20 transition-all hover:shadow-lg"
          >
            <IconQrcode className="size-8 text-foreground/60 mb-3" />
            <h3 className="font-semibold mb-1">{t("landing.bento.qrShare.title")}</h3>
            <p className="text-xs text-muted-foreground">{t("landing.bento.qrShare.description")}</p>
          </motion.div>

          {/* Family - Wide */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.4 }}
            className="col-span-2 row-span-1 rounded-2xl border border-border bg-card p-5 flex items-center gap-4 hover:border-foreground/20 transition-all hover:shadow-lg"
          >
            <IconUsers className="size-10 text-foreground/60 flex-shrink-0" />
            <div>
              <h3 className="font-semibold mb-1">{t("landing.bento.family.title")}</h3>
              <p className="text-sm text-muted-foreground">{t("landing.bento.family.description")}</p>
            </div>
          </motion.div>

          {/* Analytics - Tall */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.5 }}
            className="col-span-1 row-span-2 rounded-2xl border border-border bg-card p-5 flex flex-col hover:border-foreground/20 transition-all hover:shadow-lg"
          >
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
          </motion.div>

          {/* Secure - Small */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.6 }}
            className="col-span-1 row-span-1 rounded-2xl border border-border bg-foreground text-background p-5 hover:shadow-lg"
          >
            <IconCheck className="size-8 mb-3" />
            <h3 className="font-semibold mb-1">{t("landing.bento.secure.title")}</h3>
            <p className="text-xs opacity-80">{t("landing.bento.secure.description")}</p>
          </motion.div>

          {/* Link Sharing - Medium */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.7 }}
            className="col-span-2 row-span-1 rounded-2xl border border-border bg-card p-5 flex items-center gap-4 hover:border-foreground/20 transition-all hover:shadow-lg"
          >
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted border border-border">
              <IconLink className="size-4 text-muted-foreground" />
              <span className="text-sm font-mono">hlty.co/your-link</span>
            </div>
            <div>
              <h3 className="font-semibold mb-0.5">{t("landing.bento.shortLinks.title")}</h3>
              <p className="text-xs text-muted-foreground">{t("landing.bento.shortLinks.description")}</p>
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
  const { scrollYProgress } = useScroll()
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 100, damping: 30 })
  const [isScrolled, setIsScrolled] = useState(false)
  const [getStartedHref, setGetStartedHref] = useState("/signup")

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 50)
    window.addEventListener("scroll", handleScroll)
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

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

      {/* Section 2: Shared Case Study Preview */}
      <SharedProfilePreview t={t} />

      {/* Section 3: Bento Grid Features */}
      <BentoFeatures t={t} />

      {/* CTA */}
      <CTASection t={t} ctaHref={getStartedHref} />

      {/* Footer */}
      <footer className="relative border-t border-border">
        {/* Subtle gradient background */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-muted/30 to-muted/50 pointer-events-none" />

        <div className="relative max-w-6xl mx-auto px-6 py-16">
          {/* Main footer content */}
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-12">
            {/* Brand column */}
            <div className="flex flex-col gap-4">
              <Link href="/" className="flex items-center gap-2.5 group">
                <div className="size-9 rounded-xl bg-foreground flex items-center justify-center transition-transform group-hover:scale-105">
                  <IconHeart className="size-4.5 text-background" />
                </div>
                <span className="text-lg font-semibold tracking-tight">Halaty</span>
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

          {/* Divider */}
          <div className="my-10 h-px bg-border" />

          {/* Bottom row */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground order-2 sm:order-1">
              &copy; {new Date().getFullYear()} Halaty. {t("landing.footer.allRights")}
            </p>

            {/* Creator credit & social */}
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
    </div>
  )
}
