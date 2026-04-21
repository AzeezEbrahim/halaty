"use client"

import { useRef } from "react"
import { motion, useInView } from "framer-motion"
import { cn } from "@workspace/ui/lib/utils"
import {
  IconUpload,
  IconSparkles,
  IconChartBar,
  IconUsers,
  IconQrcode,
  IconFileTypePdf,
  IconPhoto,
  IconVideo,
  IconRadioactive,
  IconEye,
} from "@tabler/icons-react"
import { TrendingUpIcon } from "lucide-react"
import { CobeGlobe } from "@/components/cobe-globe"

export function FeatureSection({ t }: { t: (key: string) => string }) {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-100px" })

  return (
    <section ref={ref} className="py-24 px-6">
      <div className="max-w-5xl mx-auto">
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

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3">
          <FeatureCard className="md:col-span-2" delay={0.1} isInView={isInView}>
            <UploadVisual t={t} />
          </FeatureCard>

          <FeatureCard className="md:col-span-2" delay={0.2} isInView={isInView}>
            <AIInsightsVisual t={t} />
          </FeatureCard>

          <FeatureCard className="sm:col-span-2 md:col-span-2" delay={0.3} isInView={isInView}>
            <TrendsVisual t={t} isInView={isInView} />
          </FeatureCard>

          <FeatureCard className="sm:col-span-2 md:col-span-3 !p-0" delay={0.4} isInView={isInView}>
            <FamilyVisual t={t} />
          </FeatureCard>

          <FeatureCard className="sm:col-span-2 md:col-span-3 !p-0" delay={0.5} isInView={isInView}>
            <ShareVisual t={t} />
          </FeatureCard>
        </div>
      </div>
    </section>
  )
}

function FeatureCard({
  children,
  className,
  delay = 0,
  isInView,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
  isInView: boolean
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={isInView ? { opacity: 1, y: 0 } : {}}
      transition={{ delay }}
      className={cn(
        "group relative overflow-hidden rounded-2xl border bg-background px-8 pt-8 pb-6",
        className
      )}
    >
      {children}
    </motion.div>
  )
}

function FeatureTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return (
    <h3
      className={cn("font-medium text-foreground text-lg", className)}
      {...props}
    />
  )
}

function FeatureDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p className={cn("text-muted-foreground text-sm", className)} {...props} />
  )
}

const FILE_PREVIEWS = [
  {
    name: "blood-test.pdf",
    type: "PDF",
    Icon: IconFileTypePdf,
    lines: [1, 0.8, 0.6, 0.9, 0.5],
  },
  {
    name: "xray-chest.png",
    type: "PNG",
    Icon: IconPhoto,
  },
  {
    name: "surgery.mp4",
    type: "MP4",
    Icon: IconVideo,
  },
  {
    name: "brain-mri.dcm",
    type: "DICOM",
    Icon: IconRadioactive,
  },
] as const

function UploadVisual({ t }: { t: (key: string) => string }) {
  return (
    <>
      {/* File preview grid */}
      <div className="grid grid-cols-2 gap-2">
        {FILE_PREVIEWS.map((file) => (
          <div
            key={file.name}
            className="group/file relative overflow-hidden rounded-lg border bg-card p-2"
          >
            {/* Thumbnail area */}
            <div className="mb-1.5 flex aspect-[4/3] items-center justify-center rounded-md bg-muted text-muted-foreground">
              {file.type === "PDF" && file.lines ? (
                <div className="flex w-full flex-col gap-1 px-3">
                  {file.lines.map((w, i) => (
                    <div
                      key={i}
                      className="h-[3px] rounded-full bg-foreground/15"
                      style={{ width: `${w * 100}%` }}
                    />
                  ))}
                </div>
              ) : file.type === "MP4" ? (
                <div className="relative flex items-center justify-center">
                  <file.Icon className="size-6 opacity-40" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="flex size-5 items-center justify-center rounded-full bg-foreground/10">
                      <div className="ms-0.5 size-0 border-y-[4px] border-s-[6px] border-y-transparent border-s-foreground/50" />
                    </div>
                  </div>
                </div>
              ) : (
                <file.Icon className="size-6 opacity-40" />
              )}
            </div>
            {/* File info */}
            <div className="flex items-center gap-1">
              <span className="flex-1 truncate text-[10px] text-muted-foreground">
                {file.name}
              </span>
              <IconEye className="size-3 text-muted-foreground/40" />
            </div>
            {/* Type badge */}
            <span className="absolute end-1.5 top-1.5 rounded bg-foreground/10 px-1 py-0.5 text-[8px] font-semibold leading-none text-muted-foreground">
              {file.type}
            </span>
          </div>
        ))}
      </div>
      <div className="relative mt-5 space-y-1.5 text-center">
        <FeatureTitle>{t("landing.bento.upload.title")}</FeatureTitle>
        <FeatureDescription>
          {t("landing.bento.upload.description")}
        </FeatureDescription>
      </div>
    </>
  )
}

function AIInsightsVisual({ t }: { t: (key: string) => string }) {
  return (
    <>
      <div className="relative mx-auto flex size-32 items-center justify-center rounded-full border bg-background shadow-xs outline outline-border outline-offset-4">
        <IconSparkles className="size-14 text-primary/90" />
        <div className="absolute inset-0 scale-120 bg-radial from-foreground/15 via-foreground/5 to-transparent blur-xl" />
      </div>
      <div className="relative mt-6 space-y-1.5 text-center">
        <FeatureTitle>{t("landing.bento.aiInsights.title")}</FeatureTitle>
        <FeatureDescription>
          {t("landing.bento.aiInsights.description")}
        </FeatureDescription>
      </div>
    </>
  )
}

function TrendsVisual({
  t,
  isInView,
}: {
  t: (key: string) => string
  isInView: boolean
}) {
  return (
    <>
      <div className="min-h-32">
        <div className="absolute top-8 start-8 flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
            <TrendingUpIcon className="size-4" />
          </div>
        </div>
        <HealthChartSvg
          className="translate-x-[5%] rtl:-translate-x-[5%] -rotate-2 scale-150"
          isInView={isInView}
        />
      </div>
      <div className="relative z-10 mt-6 space-y-1.5 text-center">
        <FeatureTitle>{t("landing.bento.trends.title")}</FeatureTitle>
        <FeatureDescription>
          {t("landing.bento.trends.description")}
        </FeatureDescription>
      </div>
    </>
  )
}

function FamilyVisual({ t }: { t: (key: string) => string }) {
  return (
    <div className="grid h-full sm:grid-cols-2">
      <div className="relative z-10 space-y-6 py-8 ps-8 pe-2">
        <div className="flex size-12 items-center justify-center rounded-full border bg-card shadow-xs outline outline-border/80 outline-offset-2">
          <IconUsers className="size-5 text-primary/80" />
        </div>
        <div className="space-y-2">
          <FeatureTitle className="text-base">
            {t("landing.bento.family.title")}
          </FeatureTitle>
          <FeatureDescription>
            {t("landing.bento.family.description")}
          </FeatureDescription>
        </div>
      </div>
      {/* Family figures */}
      <div className="mask-b-from-90% relative flex items-end justify-center">
        <img
          src="/illustrations/family-figure-2.svg"
          alt=""
          aria-hidden="true"
          width={100}
          height={144}
          className="h-36 w-auto opacity-[0.12] dark:invert dark:opacity-[0.18]"
        />
        <img
          src="/illustrations/family-figure-1.svg"
          alt=""
          aria-hidden="true"
          width={112}
          height={160}
          className="-ms-8 h-40 w-auto opacity-[0.12] dark:invert dark:opacity-[0.18]"
        />
      </div>
    </div>
  )
}

function ShareVisual({ t }: { t: (key: string) => string }) {
  return (
    <div dir="ltr" className="relative grid max-h-120 sm:grid-cols-2">
      {/* Decorative QR code — ghosted background */}
      <IconQrcode
        className="pointer-events-none absolute start-6 top-4 size-28 opacity-[0.06] dark:invert dark:opacity-[0.10]"
        strokeWidth={1}
        aria-hidden="true"
      />
      <div dir="auto" className="relative z-10 space-y-6 pt-8 pb-4 ps-8 sm:pb-8">
        <div className="flex size-12 items-center justify-center rounded-full border bg-card shadow-xs outline outline-border/80 outline-offset-2">
          <IconQrcode className="size-5 text-primary/80" />
        </div>
        <div className="space-y-2">
          <FeatureTitle className="text-base">
            {t("landing.bento.shareGlobal.title")}
          </FeatureTitle>
          <FeatureDescription>
            {t("landing.bento.shareGlobal.description")}
          </FeatureDescription>
        </div>
      </div>
      <div className="relative">
        <CobeGlobe className="-top-[12%] right-0 sm:absolute" />
      </div>
    </div>
  )
}

function HealthChartSvg({
  className,
  isInView,
}: {
  className?: string
  isInView: boolean
}) {
  return (
    <svg
      fill="none"
      viewBox="0 0 300 128"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <motion.path
        clipRule="evenodd"
        d="M3 123C3 123 14.3298 94.153 35.1282 88.0957C55.9266 82.0384 65.9333 80.5508 65.9333 80.5508C65.9333 80.5508 80.699 80.5508 92.1777 80.5508C103.656 80.5508 100.887 63.5348 109.06 63.5348C117.233 63.5348 117.217 91.9728 124.78 91.9728C132.343 91.9728 142.264 78.03 153.831 80.5508C165.398 83.0716 186.825 91.9728 193.761 91.9728C200.697 91.9728 206.296 63.5348 214.07 63.5348C221.844 63.5348 238.653 93.7771 244.234 91.9728C249.814 90.1684 258.8 60 266.19 60C272.075 60 284.1 88.057 286.678 88.0957C294.762 88.2171 300.192 72.9284 305.423 72.9284C312.323 72.9284 323.377 65.2437 335.553 63.5348C347.729 61.8259 348.218 82.07 363.639 80.5508C367.875 80.1335 372.949 82.2017 376.437 87.1008C379.446 91.3274 381.054 97.4325 382.521 104.647C383.479 109.364 382.521 123 382.521 123"
        fill="url(#halaty_chart_gradient)"
        fillRule="evenodd"
        initial={{ opacity: 0 }}
        animate={isInView ? { opacity: 1 } : {}}
        transition={{ delay: 0.5, duration: 0.8 }}
      />
      <motion.path
        className="text-primary"
        d="M3 121.077C3 121.077 15.3041 93.6691 36.0195 87.756C56.7349 81.8429 66.6632 80.9723 66.6632 80.9723C66.6632 80.9723 80.0327 80.9723 91.4656 80.9723C102.898 80.9723 100.415 64.2824 108.556 64.2824C116.696 64.2824 117.693 92.1332 125.226 92.1332C132.759 92.1332 142.07 78.5115 153.591 80.9723C165.113 83.433 186.092 92.1332 193 92.1332C199.908 92.1332 205.274 64.2824 213.017 64.2824C220.76 64.2824 237.832 93.8946 243.39 92.1332C248.948 90.3718 257.923 60.5 265.284 60.5C271.145 60.5 283.204 87.7182 285.772 87.756C293.823 87.8746 299.2 73.0802 304.411 73.0802C311.283 73.0802 321.425 65.9506 333.552 64.2824C345.68 62.6141 346.91 82.4553 362.27 80.9723C377.629 79.4892 383 106.605 383 106.605"
        stroke="currentColor"
        strokeWidth="1"
        initial={{ pathLength: 0 }}
        animate={isInView ? { pathLength: 1 } : {}}
        transition={{ delay: 0.4, duration: 1.2, ease: "easeOut" }}
      />
      <defs>
        <linearGradient
          gradientUnits="userSpaceOnUse"
          id="halaty_chart_gradient"
          x1="3"
          x2="3"
          y1="60"
          y2="123"
        >
          <stop className="text-primary/20" stopColor="currentColor" />
          <stop
            className="text-background"
            offset="1"
            stopColor="currentColor"
            stopOpacity="0.103775"
          />
        </linearGradient>
      </defs>
    </svg>
  )
}
