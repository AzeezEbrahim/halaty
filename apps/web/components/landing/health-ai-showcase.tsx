"use client"

import { motion } from "motion/react"
import {
  IconTrendingUp,
  IconCircleCheck,
  IconSparkles,
  IconActivity,
} from "@tabler/icons-react"
import { LineChart, Line } from "@/components/charts/line-chart"
import { AreaChart, Area } from "@/components/charts/area-chart"
import { Grid } from "@/components/charts/grid"
import { useChart } from "@/components/charts/chart-context"

// ─── Static demo data ───────────────────────────────────────────────────────

// Realistic fluctuating data — not monotonic
const CHOLESTEROL_LDL_DATA = [
  { date: "2025-01-15", cholesterol: 195, ldl: 125 },
  { date: "2025-02-15", cholesterol: 188, ldl: 118 },
  { date: "2025-03-15", cholesterol: 204, ldl: 135 },
  { date: "2025-04-15", cholesterol: 197, ldl: 128 },
  { date: "2025-05-15", cholesterol: 210, ldl: 140 },
  { date: "2025-06-15", cholesterol: 215, ldl: 142 },
]

const HEART_RATE_DATA = [
  { date: "2025-06-15T00:00", hr: 62 },
  { date: "2025-06-15T04:00", hr: 58 },
  { date: "2025-06-15T08:00", hr: 72 },
  { date: "2025-06-15T10:00", hr: 85 },
  { date: "2025-06-15T12:00", hr: 78 },
  { date: "2025-06-15T14:00", hr: 82 },
  { date: "2025-06-15T16:00", hr: 90 },
  { date: "2025-06-15T18:00", hr: 76 },
  { date: "2025-06-15T20:00", hr: 68 },
  { date: "2025-06-15T23:00", hr: 60 },
]

const BIOMARKER_DATA = [
  { name: "Chol", value: 215, ref: 200 },
  { name: "Glu", value: 98, ref: 100 },
  { name: "LDL", value: 142, ref: 130 },
]

// Normal reference ranges (upper bounds)
const CHOLESTEROL_NORMAL_MAX = 200
const LDL_NORMAL_MAX = 130

// ─── Custom chart overlays ──────────────────────────────────────────────────

/** Renders a shaded horizontal band for the normal reference range */
function NormalRangeBand({ min, max }: { min: number; max: number }) {
  const { yScale, innerWidth, isLoaded } = useChart()

  const y1 = yScale(max) ?? 0
  const y2 = yScale(min) ?? 0
  const bandHeight = y2 - y1

  if (bandHeight <= 0) return null

  return (
    <g>
      <rect
        x={0}
        y={y1}
        width={innerWidth}
        height={bandHeight}
        fill="var(--foreground)"
        opacity={isLoaded ? 0.04 : 0}
        style={{ transition: "opacity 0.6s ease" }}
      />
      {/* Top edge label */}
      <text
        x={innerWidth + 4}
        y={y1}
        dominantBaseline="middle"
        fill="var(--muted-foreground)"
        fontSize={6}
        fontFamily="var(--font-sans), system-ui, sans-serif"
        opacity={0.6}
      >
        {max}
      </text>
    </g>
  )
}

/** Renders dots + value labels at each data point */
function DataPoints({
  dataKey,
  color = "var(--foreground)",
  offsetY = -10,
  fontSize = 8,
}: {
  dataKey: string
  color?: string
  offsetY?: number
  fontSize?: number
}) {
  const { data, xScale, yScale, xAccessor, isLoaded } = useChart()

  if (!isLoaded) return null

  return (
    <g>
      {data.map((d, i) => {
        const val = d[dataKey]
        if (typeof val !== "number") return null
        const cx = xScale(xAccessor(d)) ?? 0
        const cy = yScale(val) ?? 0
        return (
          <g key={i}>
            <circle cx={cx} cy={cy} r={3.5} fill="var(--background)" stroke={color} strokeWidth={1.5} />
            <circle cx={cx} cy={cy} r={1.5} fill={color} />
            <text
              x={cx}
              y={cy + offsetY}
              textAnchor="middle"
              fill={color}
              fontSize={fontSize}
              fontWeight={600}
              fontFamily="var(--font-sans), system-ui, sans-serif"
            >
              {val}
            </text>
          </g>
        )
      })}
    </g>
  )
}

/** Renders Y-axis tick labels on the left side */
function YAxis({ numTicks = 4 }: { numTicks?: number }) {
  const { yScale, innerHeight } = useChart()

  const ticks = yScale.ticks(numTicks)

  return (
    <g>
      {ticks.map((tick) => {
        const y = yScale(tick) ?? 0
        if (y < -2 || y > innerHeight + 2) return null
        return (
          <text
            key={tick}
            x={-6}
            y={y}
            textAnchor="end"
            dominantBaseline="middle"
            fill="var(--muted-foreground)"
            fontSize={7}
            fontFamily="var(--font-sans), system-ui, sans-serif"
          >
            {tick}
          </text>
        )
      })}
    </g>
  )
}

/** Renders X-axis tick labels along the bottom — skips labels for dense datasets */
function XAxisLabels({
  format = "short",
  maxLabels = 6,
}: {
  format?: "short" | "time"
  maxLabels?: number
}) {
  const { data, xScale, xAccessor, innerHeight } = useChart()

  // Calculate skip interval to avoid overcrowding
  const step = Math.max(1, Math.ceil(data.length / maxLabels))

  return (
    <g>
      {data.map((d, i) => {
        if (i % step !== 0 && i !== data.length - 1) return null
        const x = xScale(xAccessor(d)) ?? 0
        const date = xAccessor(d)
        const label =
          format === "time"
            ? date.toLocaleTimeString("en-US", { hour: "2-digit", hour12: false }) + "h"
            : date.toLocaleDateString("en-US", { month: "short" })
        return (
          <text
            key={i}
            x={x}
            y={innerHeight + 12}
            textAnchor="middle"
            fill="var(--muted-foreground)"
            fontSize={7}
            fontFamily="var(--font-sans), system-ui, sans-serif"
          >
            {label}
          </text>
        )
      })}
    </g>
  )
}

// ─── Component ──────────────────────────────────────────────────────────────

interface HealthAIShowcaseProps {
  t: (key: string) => string
}

export function HealthAIShowcase({ t }: HealthAIShowcaseProps) {
  return (
    <div className="space-y-3">
      {/* Zone 1: Multi-line trend chart — Cholesterol & LDL */}
      <div className="rounded-xl border border-border/60 bg-background p-3">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-medium text-foreground">
            {t("landing.labResults.cholesterolLdl")}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[9px] text-muted-foreground/60 border border-border/50 rounded px-1 py-px">
              {t("landing.labResults.normal")}
            </span>
            <span className="text-[10px] text-muted-foreground">
              {t("landing.labResults.janJun")}
            </span>
          </div>
        </div>
        <LineChart
          data={CHOLESTEROL_LDL_DATA}
          xDataKey="date"
          aspectRatio="5 / 2"
          animationDuration={1400}
          margin={{ top: 18, right: 24, bottom: 20, left: 30 }}
        >
          {/* Normal range bands */}
          <NormalRangeBand min={0} max={CHOLESTEROL_NORMAL_MAX} />
          <NormalRangeBand min={0} max={LDL_NORMAL_MAX} />
          <Grid
            horizontal
            vertical
            numTicksRows={4}
            numTicksColumns={6}
            strokeDasharray="3,3"
            strokeOpacity={0.4}
            stroke="var(--border)"
          />
          <YAxis numTicks={4} />
          <XAxisLabels format="short" maxLabels={6} />
          <Line
            dataKey="cholesterol"
            stroke="var(--foreground)"
            strokeWidth={1.5}
            fadeEdges={false}
            showHighlight={false}
          />
          <Line
            dataKey="ldl"
            stroke="var(--muted-foreground)"
            strokeWidth={1.5}
            fadeEdges={false}
            showHighlight={false}
          />
          <DataPoints dataKey="cholesterol" color="var(--foreground)" fontSize={7} />
          <DataPoints dataKey="ldl" color="var(--muted-foreground)" offsetY={10} fontSize={7} />
        </LineChart>
        {/* Legend */}
        <div className="flex items-center gap-4 mt-1.5 px-1">
          <div className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-foreground" />
            <span className="text-[10px] text-muted-foreground">Cholesterol</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-muted-foreground" />
            <span className="text-[10px] text-muted-foreground">LDL</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-3 h-2 rounded-sm bg-foreground/[0.04] border border-foreground/10" />
            <span className="text-[10px] text-muted-foreground">{t("landing.labResults.normal")}</span>
          </div>
        </div>
      </div>

      {/* Zone 2: Two-column grid — Heart Rate + Biomarkers */}
      <div className="grid grid-cols-2 gap-3">
        {/* Heart Rate Area Chart */}
        <div className="rounded-xl border border-border/60 bg-background p-3">
          <div className="flex items-center justify-between mb-0.5">
            <div className="flex items-center gap-1.5">
              <IconActivity className="size-3.5 text-foreground/60" />
              <span className="text-[10px] font-medium text-foreground/80">
                {t("landing.labResults.heartRate")}
              </span>
            </div>
          </div>
          <div className="flex items-baseline gap-1 mb-1.5">
            <span className="text-lg font-bold tabular-nums leading-none">72</span>
            <span className="text-[10px] text-muted-foreground">
              {t("landing.labResults.bpm")}
            </span>
          </div>
          <AreaChart
            data={HEART_RATE_DATA}
            xDataKey="date"
            aspectRatio="4 / 3"
            animationDuration={1600}
            margin={{ top: 14, right: 8, bottom: 20, left: 24 }}
          >
            <Grid
              horizontal
              numTicksRows={3}
              strokeDasharray="3,3"
              strokeOpacity={0.3}
              stroke="var(--border)"
              fadeHorizontal={false}
            />
            <YAxis numTicks={3} />
            <XAxisLabels format="time" maxLabels={4} />
            <Area
              dataKey="hr"
              fill="var(--foreground)"
              stroke="var(--foreground)"
              fillOpacity={0.06}
              strokeWidth={1.5}
              fadeEdges={false}
              showHighlight={false}
            />
            <DataPoints dataKey="hr" color="var(--foreground)" fontSize={6} offsetY={-8} />
          </AreaChart>
        </div>

        {/* Biomarkers */}
        <div className="rounded-xl border border-border/60 bg-background p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-medium text-foreground/80">
              {t("landing.labResults.biomarkers")}
            </span>
            <span className="text-[9px] text-muted-foreground">
              {t("landing.labResults.vsRef")}
            </span>
          </div>

          <div className="space-y-2.5">
            {BIOMARKER_DATA.map((item) => {
              const isHigh = item.value > item.ref
              const pct = Math.min((item.value / (item.ref * 1.4)) * 100, 100)
              const refPct = Math.min((item.ref / (item.ref * 1.4)) * 100, 100)
              return (
                <div key={item.name} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-medium text-foreground/70">
                      {item.name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold tabular-nums text-foreground">
                        {item.value}
                      </span>
                      {isHigh && (
                        <span className="text-[8px] text-foreground/50 border border-foreground/15 rounded px-1 py-px font-medium">
                          {t("landing.labResults.high")}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="relative h-1.5 rounded-full bg-foreground/[0.06] overflow-hidden">
                    {/* Reference marker line */}
                    <div
                      className="absolute top-0 bottom-0 w-px bg-foreground/25"
                      style={{ left: `${refPct}%` }}
                    />
                    {/* Value bar */}
                    <motion.div
                      className={`absolute inset-y-0 start-0 rounded-full ${
                        isHigh ? "bg-foreground/50" : "bg-foreground/25"
                      }`}
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 1.2, ease: [0.85, 0, 0.15, 1], delay: 0.3 }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Zone 3: AI Insights Strip */}
      <motion.div
        className="rounded-xl border border-border/60 bg-background px-3 py-2.5"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 1.2 }}
      >
        <div className="flex items-center gap-1.5 mb-1.5">
          <IconSparkles className="size-3 text-foreground/50" />
          <span className="text-[10px] font-semibold text-foreground/60 uppercase tracking-wider">
            {t("landing.labResults.aiInsights")}
          </span>
        </div>
        <div className="space-y-1">
          <div className="flex items-start gap-2">
            <IconTrendingUp className="size-3 text-foreground/50 shrink-0 mt-0.5" />
            <span className="text-[10px] text-muted-foreground leading-relaxed">
              {t("landing.labResults.insightCholesterol")}
            </span>
          </div>
          <div className="flex items-start gap-2">
            <IconCircleCheck className="size-3 text-foreground/50 shrink-0 mt-0.5" />
            <span className="text-[10px] text-muted-foreground leading-relaxed">
              {t("landing.labResults.insightGlucose")}
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
