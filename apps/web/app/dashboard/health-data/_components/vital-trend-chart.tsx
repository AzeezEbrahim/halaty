"use client";

import * as React from "react";
import { IconChartLine } from "@tabler/icons-react";
import { Brush, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip } from "@workspace/ui/components/chart";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { cn } from "@workspace/ui/lib/utils";
import type { ProfileVitalResult } from "@/hooks/use-health-trends";
import { groupVitalsByType, normalizeDate, formatDateTick, filterByDateRange, formatVitalType, type DateRange } from "@/hooks/use-health-trends";
import { useIsMobile } from "@/hooks/use-mobile";
import { DateRangePills } from "./date-range-pills";

function VitalDot(props: Record<string, unknown>) {
  const cx = props.cx as number;
  const cy = props.cy as number;
  const value = props.value as number | undefined;
  const displayVal = value != null ? (value % 1 === 0 ? String(value) : value.toFixed(1)) : "";
  return (
    <g>
      <circle cx={cx} cy={cy} r={4.5} fill="var(--foreground)" stroke="var(--background)" strokeWidth={2} />
      <text fill="var(--foreground)" x={cx} y={cy - 12} textAnchor="middle" fontSize={12} fontWeight={600}>
        {displayVal}
      </text>
    </g>
  );
}

function VitalTooltipContent({ active, payload }: {
  active?: boolean;
  payload?: Array<{ payload: Record<string, unknown> }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  return (
    <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
      <p className="font-medium">{String(d.documentTitle)}</p>
      <p className="font-mono mt-1">{String(d.value)} {String(d.unit)}</p>
      <p className="text-muted-foreground mt-0.5">{String(d.date)}</p>
    </div>
  );
}

export function VitalTrendChart({
  vitals,
  selectedVital,
  t,
}: {
  vitals: ProfileVitalResult[];
  selectedVital: string;
  t: (key: string) => string;
}) {
  const isMobile = useIsMobile();
  const grouped = React.useMemo(() => groupVitalsByType(vitals), [vitals]);
  const [dateRange, setDateRange] = React.useState<DateRange>("all");

  const vitalData = grouped.get(selectedVital) ?? [];

  const allChartData = vitalData.map((v) => ({
    date: normalizeDate(v.measurement_date ?? v.document_id.slice(0, 8)),
    value: Number(v.value_primary),
    unit: v.unit,
    documentTitle: v.document_title ?? "Unknown",
    documentId: v.document_id,
    isAbnormal: false,
  }));

  const chartData = filterByDateRange(allChartData, dateRange);

  const brushRef = React.useRef({ startIndex: Math.max(0, chartData.length - 10), endIndex: chartData.length - 1, dataLength: chartData.length });
  if (brushRef.current.dataLength !== chartData.length) {
    brushRef.current = { startIndex: Math.max(0, chartData.length - 10), endIndex: chartData.length - 1, dataLength: chartData.length };
  }

  const chartConfig = {
    value: { label: selectedVital ? formatVitalType(selectedVital) : "Vital", color: "var(--foreground)" },
  } satisfies ChartConfig;

  if (!selectedVital) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          <IconChartLine className="h-6 w-6 mx-auto mb-2 opacity-50" />
          <p className="text-sm">{t("healthData.trends.explorerDesc")}</p>
        </CardContent>
      </Card>
    );
  }

  const displayUnit = chartData[0]?.unit ?? "";

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{formatVitalType(selectedVital)}</CardTitle>
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
          {displayUnit && <span>{displayUnit}</span>}
          {chartData.length > 0 && (
            <>
              {displayUnit && <span className="text-border">·</span>}
              <span>{chartData.length} {t("healthData.results")}</span>
            </>
          )}
        </div>
        <div className="flex items-center justify-end mt-2.5">
          <DateRangePills value={dateRange} onChange={setDateRange} />
        </div>
      </CardHeader>

      <CardContent>
        {chartData.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            {allChartData.length > 0 ? t("healthData.trends.noData") : t("healthData.trends.noValues")}
          </p>
        ) : (
          <>
            <ChartContainer config={chartConfig} className={cn("aspect-auto w-full rounded-lg bg-muted/40", isMobile ? "h-[220px]" : "h-[280px]")}>
              <LineChart data={chartData} margin={{ top: 28, right: 36, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--foreground)" strokeOpacity={0.06} />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  tickFormatter={formatDateTick}
                  tick={{ fontSize: 12, fill: "var(--foreground)", fillOpacity: 0.5 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  width={50}
                  tick={{ fontSize: 12, fill: "var(--foreground)", fillOpacity: 0.5 }}
                  tickFormatter={(v: number) => {
                    if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
                    if (v % 1 === 0) return String(v);
                    return v.toFixed(1);
                  }}
                />
                <ChartTooltip cursor={false} content={<VitalTooltipContent />} />
                <Line
                  dataKey="value"
                  type="monotone"
                  stroke="var(--foreground)"
                  strokeWidth={1.5}
                  dot={<VitalDot />}
                  activeDot={() => <></>}
                />
                {!isMobile && chartData.length >= 2 && (
                  <Brush
                    dataKey="date"
                    height={28}
                    stroke="var(--border)"
                    fill="var(--muted)"
                    tickFormatter={formatDateTick}
                    travellerWidth={8}
                    startIndex={brushRef.current.startIndex}
                    endIndex={brushRef.current.endIndex}
                    onChange={(range) => {
                      brushRef.current = { startIndex: range.startIndex ?? 0, endIndex: range.endIndex ?? 0, dataLength: chartData.length };
                    }}
                  />
                )}
              </LineChart>
            </ChartContainer>
            {!isMobile && chartData.length >= 2 && (
              <p className="text-[10px] text-muted-foreground/60 text-center mt-1">{t("healthData.trends.dragToSelect")}</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
