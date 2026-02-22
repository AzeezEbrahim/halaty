"use client"

import { CartesianGrid, Line, LineChart, XAxis } from "recharts"
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@workspace/ui/components/chart"

interface NumberDotLineChartProps {
  title: string
  description: string
  data: Record<string, string | number>[]
  dataKey: string
  xAxisKey?: string
  value: string
  unit: string
  trend: string
  max: number
  highLabel: string
  normalLabel: string
}

export function NumberDotLineChart({
  title,
  description,
  data,
  dataKey,
  xAxisKey = "month",
  value,
  unit,
  trend,
  max,
  highLabel,
  normalLabel,
}: NumberDotLineChartProps) {
  const abnormal = Number(value) > max
  const trendDown = trend.startsWith("-")
  const config = {
    [dataKey]: {
      label: title,
      color: abnormal
        ? "hsl(var(--destructive))"
        : "var(--chart-2)",
    },
  } satisfies ChartConfig

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {/* Header */}
      <div className="flex items-center justify-between px-3 pt-2.5 pb-1">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold">{title}</span>
            <span
              className={`rounded px-1 py-px text-[8px] font-medium ${
                abnormal
                  ? "bg-destructive/10 text-destructive"
                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {abnormal ? highLabel : normalLabel}
            </span>
          </div>
          <p className="text-[10px] text-muted-foreground">{description}</p>
        </div>
        <div className="text-end">
          <div className="flex items-baseline gap-1">
            <span
              className={`text-lg font-bold tabular-nums leading-none ${
                abnormal ? "text-destructive" : ""
              }`}
            >
              {value}
            </span>
            <span className="text-[9px] text-muted-foreground">{unit}</span>
          </div>
          <span
            className={`text-[9px] font-medium ${
              trendDown
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-destructive"
            }`}
          >
            {trend}
          </span>
        </div>
      </div>

      {/* Number dot line chart */}
      <div className="px-1.5 pb-1">
        <ChartContainer config={config} className="h-[100px] w-full">
          <LineChart
            data={data}
            margin={{ left: 12, right: 12, top: 16, bottom: 0 }}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey={xAxisKey}
              tickLine={false}
              axisLine={false}
              tickMargin={6}
              tick={{ fontSize: 8 }}
              tickFormatter={(v: string) => v.slice(0, 3)}
            />
            <ChartTooltip
              cursor={false}
              content={<ChartTooltipContent hideLabel />}
            />
            <Line
              dataKey={dataKey}
              type="linear"
              stroke={`var(--color-${dataKey})`}
              strokeDasharray="4 4"
              strokeWidth={1.5}
              dot={(
                dotProps: React.SVGProps<SVGCircleElement> & {
                  value?: number
                }
              ) => {
                const {
                  cx,
                  cy,
                  stroke: dotStroke,
                  value: dotVal,
                } = dotProps
                const out = (dotVal ?? 0) > max
                const fill = out
                  ? "hsl(var(--destructive))"
                  : (dotStroke as string)
                return (
                  <g key={`${cx}-${cy}`}>
                    <circle cx={cx} cy={cy} r={12} fill={fill} />
                    <text
                      x={cx}
                      y={(cy as number) + 4}
                      textAnchor="middle"
                      fontSize={8}
                      fontWeight={600}
                      fill="#fff"
                    >
                      {dotVal}
                    </text>
                  </g>
                )
              }}
              activeDot={() => <g />}
            />
          </LineChart>
        </ChartContainer>
      </div>
    </div>
  )
}
