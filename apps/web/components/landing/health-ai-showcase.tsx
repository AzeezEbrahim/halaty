"use client"

import { motion } from "motion/react"
import {
  IconTrendingUp,
  IconCircleCheck,
  IconSparkles,
} from "@tabler/icons-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  XAxis,
  ReferenceLine,
} from "recharts"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@workspace/ui/components/chart"
import { LineChart, Line } from "@/components/charts/line-chart"
import { Grid } from "@/components/charts/grid"
import { useChart } from "@/components/charts/chart-context"

// ─── Static demo data ───────────────────────────────────────────────────────

const LINE_CHART_DATA = [
  { date: "2025-01-15", hdl: 52, ldl: 125 },
  { date: "2025-02-15", hdl: 48, ldl: 118 },
  { date: "2025-03-15", hdl: 55, ldl: 135 },
  { date: "2025-04-15", hdl: 50, ldl: 128 },
  { date: "2025-05-15", hdl: 58, ldl: 140 },
  { date: "2025-06-15", hdl: 62, ldl: 142 },
]

// 31 daily blood pressure readings (January 2025)
const BLOOD_PRESSURE_DATA = [
  { day: "1",  systolic: 118, diastolic: 76 },
  { day: "2",  systolic: 122, diastolic: 80 },
  { day: "3",  systolic: 115, diastolic: 74 },
  { day: "4",  systolic: 128, diastolic: 84 },
  { day: "5",  systolic: 132, diastolic: 88 },
  { day: "6",  systolic: 120, diastolic: 78 },
  { day: "7",  systolic: 125, diastolic: 82 },
  { day: "8",  systolic: 119, diastolic: 77 },
  { day: "9",  systolic: 135, diastolic: 90 },
  { day: "10", systolic: 130, diastolic: 86 },
  { day: "11", systolic: 124, diastolic: 80 },
  { day: "12", systolic: 118, diastolic: 75 },
  { day: "13", systolic: 140, diastolic: 92 },
  { day: "14", systolic: 136, diastolic: 89 },
  { day: "15", systolic: 128, diastolic: 83 },
  { day: "16", systolic: 122, diastolic: 79 },
  { day: "17", systolic: 116, diastolic: 73 },
  { day: "18", systolic: 126, diastolic: 82 },
  { day: "19", systolic: 134, diastolic: 88 },
  { day: "20", systolic: 138, diastolic: 91 },
  { day: "21", systolic: 129, diastolic: 84 },
  { day: "22", systolic: 121, diastolic: 78 },
  { day: "23", systolic: 117, diastolic: 75 },
  { day: "24", systolic: 133, diastolic: 87 },
  { day: "25", systolic: 127, diastolic: 83 },
  { day: "26", systolic: 142, diastolic: 94 },
  { day: "27", systolic: 137, diastolic: 90 },
  { day: "28", systolic: 125, diastolic: 81 },
  { day: "29", systolic: 120, diastolic: 77 },
  { day: "30", systolic: 131, diastolic: 86 },
  { day: "31", systolic: 126, diastolic: 82 },
]

// HDL: higher is better — normal ≥ 40, optimal ≥ 60
const HDL_NORMAL_MIN = 40
const HDL_NORMAL_MAX = 60
// LDL: lower is better — normal 70–130
const LDL_NORMAL_MIN = 70
const LDL_NORMAL_MAX = 130
const SYSTOLIC_NORMAL_MAX = 120

const bpChartConfig = {
  systolic: {
    label: "Systolic",
    color: "var(--foreground)",
  },
  diastolic: {
    label: "Diastolic",
    color: "var(--muted-foreground)",
  },
} satisfies ChartConfig

const RED = "#ef4444"

// ─── Custom chart overlays (for line charts) ────────────────────────────────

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
        fontSize={8}
        fontFamily="var(--font-sans), system-ui, sans-serif"
        opacity={0.6}
      >
        {max}
      </text>
      {/* Bottom edge label — only show when min > 0 */}
      {min > 0 && (
        <text
          x={innerWidth + 4}
          y={y2}
          dominantBaseline="middle"
          fill="var(--muted-foreground)"
          fontSize={8}
          fontFamily="var(--font-sans), system-ui, sans-serif"
          opacity={0.6}
        >
          {min}
        </text>
      )}
    </g>
  )
}

/** Renders dots + value labels at each data point, coloring out-of-range points red */
function DataPoints({
  dataKey,
  color = "var(--foreground)",
  offsetY = -10,
  fontSize = 10,
  normalMax,
  normalMin,
}: {
  dataKey: string
  color?: string
  offsetY?: number
  fontSize?: number
  /** Upper bound — values above this are abnormal */
  normalMax?: number
  /** Lower bound — values below this are abnormal */
  normalMin?: number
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
        const isOutOfRange =
          (normalMax !== undefined && val > normalMax) ||
          (normalMin !== undefined && val < normalMin)
        const pointColor = isOutOfRange ? RED : color
        return (
          <g key={i}>
            <circle cx={cx} cy={cy} r={4.5} fill={pointColor} stroke="var(--background)" strokeWidth={2} />
            <text
              x={cx}
              y={cy + offsetY}
              textAnchor="middle"
              fill={pointColor}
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
            fontSize={9}
            fontFamily="var(--font-sans), system-ui, sans-serif"
          >
            {tick}
          </text>
        )
      })}
    </g>
  )
}

/** Renders X-axis date labels along the bottom */
function XAxisLabels({ maxLabels = 6 }: { maxLabels?: number }) {
  const { data, xScale, xAccessor, innerHeight } = useChart()

  const step = Math.max(1, Math.ceil(data.length / maxLabels))

  return (
    <g>
      {data.map((d, i) => {
        if (i % step !== 0 && i !== data.length - 1) return null
        const x = xScale(xAccessor(d)) ?? 0
        const date = xAccessor(d)
        const label = date.toLocaleDateString("en-US", { month: "short" })
        return (
          <text
            key={i}
            x={x}
            y={innerHeight + 14}
            textAnchor="middle"
            fill="var(--muted-foreground)"
            fontSize={9}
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
    <div className="space-y-2 sm:space-y-3">
      {/* Zone 1: Two separate line charts — HDL & LDL (always 2-col grid) */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {/* HDL — higher is better */}
        <div className="rounded-xl border border-border/60 bg-background p-2 sm:p-3">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1 sm:gap-1.5">
              <span className="text-[10px] sm:text-xs font-medium text-foreground">
                {t("landing.labResults.hdl")}
              </span>
              <span className="hidden sm:inline text-[9px] text-muted-foreground">
                {HDL_NORMAL_MIN}–{HDL_NORMAL_MAX} {t("landing.labResults.mgdl")}
              </span>
            </div>
            <span
              className="text-[7px] sm:text-[8px] rounded px-1 py-px font-medium"
              style={{ color: "var(--muted-foreground)", border: "1px solid var(--border)" }}
            >
              {t("landing.labResults.normal")}
            </span>
          </div>
          <div className="flex items-baseline gap-1 mb-1.5">
            <span className="text-base sm:text-lg font-bold tabular-nums leading-none">
              62
            </span>
            <span className="text-[9px] sm:text-[10px] text-muted-foreground">
              {t("landing.labResults.mgdl")}
            </span>
          </div>
          <LineChart
            data={LINE_CHART_DATA}
            xDataKey="date"
            aspectRatio="4 / 3"
            animationDuration={1400}
            margin={{ top: 16, right: 24, bottom: 22, left: 30 }}
          >
            <NormalRangeBand min={HDL_NORMAL_MIN} max={HDL_NORMAL_MAX} />
            <Grid
              horizontal
              numTicksRows={3}
              strokeDasharray="3,3"
              strokeOpacity={0.3}
              stroke="var(--border)"
            />
            <YAxis numTicks={3} />
            <XAxisLabels maxLabels={6} />
            <Line
              dataKey="hdl"
              stroke="var(--foreground)"
              strokeWidth={1.5}
              fadeEdges={false}
              showHighlight={false}
            />
            <DataPoints
              dataKey="hdl"
              color="var(--foreground)"
              fontSize={9}
              normalMin={HDL_NORMAL_MIN}
              normalMax={HDL_NORMAL_MAX}
            />
          </LineChart>
        </div>

        {/* LDL — lower is better */}
        <div className="rounded-xl border border-border/60 bg-background p-2 sm:p-3">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1 sm:gap-1.5">
              <span className="text-[10px] sm:text-xs font-medium text-foreground">
                {t("landing.labResults.ldl")}
              </span>
              <span className="hidden sm:inline text-[9px] text-muted-foreground">
                {LDL_NORMAL_MIN}–{LDL_NORMAL_MAX} {t("landing.labResults.mgdl")}
              </span>
            </div>
            <span
              className="text-[7px] sm:text-[8px] rounded px-1 py-px font-medium"
              style={{ color: RED, border: `1px solid ${RED}30` }}
            >
              {t("landing.labResults.abnormal")}
            </span>
          </div>
          <div className="flex items-baseline gap-1 mb-1.5">
            <span className="text-base sm:text-lg font-bold tabular-nums leading-none" style={{ color: RED }}>
              142
            </span>
            <span className="text-[9px] sm:text-[10px] text-muted-foreground">
              {t("landing.labResults.mgdl")}
            </span>
          </div>
          <LineChart
            data={LINE_CHART_DATA}
            xDataKey="date"
            aspectRatio="4 / 3"
            animationDuration={1400}
            margin={{ top: 16, right: 24, bottom: 22, left: 30 }}
          >
            <NormalRangeBand min={LDL_NORMAL_MIN} max={LDL_NORMAL_MAX} />
            <Grid
              horizontal
              numTicksRows={3}
              strokeDasharray="3,3"
              strokeOpacity={0.3}
              stroke="var(--border)"
            />
            <YAxis numTicks={3} />
            <XAxisLabels maxLabels={6} />
            <Line
              dataKey="ldl"
              stroke="var(--foreground)"
              strokeWidth={1.5}
              fadeEdges={false}
              showHighlight={false}
            />
            <DataPoints
              dataKey="ldl"
              color="var(--foreground)"
              fontSize={9}
              normalMax={LDL_NORMAL_MAX}
            />
          </LineChart>
        </div>
      </div>

      {/* Zone 2: Blood Pressure bar chart (full width) — shadcn/recharts */}
      <div className="rounded-xl border border-border/60 bg-background p-2 sm:p-3">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="text-[10px] sm:text-xs font-medium text-foreground">
              {t("landing.labResults.bloodPressure")}
            </span>
            <div className="hidden sm:flex items-center gap-1.5">
              <span className="flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-foreground" />
                <span className="text-[9px] text-muted-foreground">{t("landing.labResults.systolic")}</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-muted-foreground/50" />
                <span className="text-[9px] text-muted-foreground">{t("landing.labResults.diastolic")}</span>
              </span>
            </div>
          </div>
          <span className="text-[9px] sm:text-[10px] text-muted-foreground">
            {t("landing.labResults.january2025")}
          </span>
        </div>
        <ChartContainer config={bpChartConfig} className="h-[100px] sm:h-[140px] w-full">
          <BarChart data={BLOOD_PRESSURE_DATA} barGap={1} barCategoryGap="16%">
            <CartesianGrid vertical={false} strokeDasharray="3 3" strokeOpacity={0.3} />
            <XAxis
              dataKey="day"
              tickLine={false}
              tickMargin={8}
              axisLine={false}
              interval={4}
              tick={{ fontSize: 9, fill: "var(--muted-foreground)" }}
            />
            <ChartTooltip
              cursor={false}
              content={<ChartTooltipContent indicator="dashed" />}
            />
            <ReferenceLine
              y={SYSTOLIC_NORMAL_MAX}
              stroke="var(--muted-foreground)"
              strokeDasharray="4 3"
              strokeOpacity={0.5}
              label={{ value: "120", position: "right", fontSize: 8, fill: "var(--muted-foreground)" }}
            />
            <Bar dataKey="systolic" radius={[2, 2, 0, 0]}>
              {BLOOD_PRESSURE_DATA.map((entry, index) => (
                <Cell
                  key={index}
                  fill={entry.systolic >= 130 ? RED : "var(--foreground)"}
                />
              ))}
            </Bar>
            <Bar dataKey="diastolic" fill="var(--muted-foreground)" fillOpacity={0.4} radius={[2, 2, 0, 0]} />
          </BarChart>
        </ChartContainer>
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
              {t("landing.labResults.insightHdl")}
            </span>
          </div>
          <div className="flex items-start gap-2">
            <IconCircleCheck className="size-3 text-foreground/50 shrink-0 mt-0.5" />
            <span className="text-[10px] text-muted-foreground leading-relaxed">
              {t("landing.labResults.insightBloodPressure")}
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
