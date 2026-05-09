"use client";

import * as React from "react";
import { IconChartLine, IconInfoCircle } from "@tabler/icons-react";
import { Brush, CartesianGrid, Line, LineChart, XAxis, YAxis, ReferenceArea } from "recharts";
import { type ChartConfig, ChartContainer } from "@workspace/ui/components/chart";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import type { ProfileLabResult } from "@/hooks/use-health-trends";
import { groupLabsByTest, normalizeDate, formatDateTick, filterByDateRange, type DateRange } from "@/hooks/use-health-trends";
import { useIsMobile } from "@/hooks/use-mobile";
import { DateRangePills } from "./date-range-pills";
import { DotPopover, type DotPopoverHandle } from "./dot-popover";

const ABNORMAL_RED = "#ef4444";

export function LabTrendChart({
  labs,
  selectedTest,
  t,
  onDotClick,
}: {
  labs: ProfileLabResult[];
  selectedTest: string;
  t: (key: string) => string;
  /**
   * Optional override for what happens when a data point is clicked.
   * Default: opens `/dashboard/documents/<docId>?highlight=<labId>` in
   * a new tab — the right thing in the dashboard. Pass an override
   * (e.g. from the share page) to scroll to the doc inline instead.
   */
  onDotClick?: (docId: string, labId: string) => void;
}) {
  const isMobile = useIsMobile();
  const grouped = React.useMemo(() => groupLabsByTest(labs), [labs]);
  const [dateRange, setDateRange] = React.useState<DateRange>("all");
  const [refMode, setRefMode] = React.useState<"per-doc" | "general">("per-doc");
  const [hoveredRefKey, setHoveredRefKey] = React.useState<string | null>(null);
  const [hoveredDotIndex, setHoveredDotIndex] = React.useState<number | null>(null);
  const popoverRef = React.useRef<DotPopoverHandle>(null);
  const chartContainerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => { popoverRef.current?.reset(); }, [selectedTest, dateRange]);

  const testData = grouped.get(selectedTest) ?? [];

  // General ref range (widest across all documents)
  const allRefMins = testData.map((l) => l.reference_min).filter((v): v is number => v != null);
  const allRefMaxs = testData.map((l) => l.reference_max).filter((v): v is number => v != null);
  const refMin = allRefMins.length > 0 ? Math.min(...allRefMins) : undefined;
  const refMax = allRefMaxs.length > 0 ? Math.max(...allRefMaxs) : undefined;

  // Build chart data
  const allChartData = testData.map((lab) => {
    const displayValue = lab.normalized_value ?? lab.value;
    const displayUnit = lab.canonical_unit || lab.unit;
    let dotStatus: "normal" | "borderline" | "abnormal" = "normal";
    if (lab.is_abnormal) {
      if (
        refMode === "general" && (refMin != null || refMax != null) && displayValue != null &&
        (refMin == null || displayValue >= refMin) && (refMax == null || displayValue <= refMax)
      ) {
        dotStatus = "borderline";
      } else {
        dotStatus = "abnormal";
      }
    }
    return {
      date: normalizeDate(lab.test_date ?? lab.document_id.slice(0, 8)),
      value: displayValue,
      unit: displayUnit,
      refMin: lab.reference_min,
      refMax: lab.reference_max,
      isAbnormal: lab.is_abnormal,
      dotStatus,
      documentTitle: lab.document_title ?? "Unknown",
      documentId: lab.document_id,
      labId: lab.id,
      originalTestName: lab.test_name,
      originalValue: lab.value,
      originalUnit: lab.unit,
      originalRefMin: lab.original_reference_min,
      originalRefMax: lab.original_reference_max,
      wasNormalized: lab.normalized_value !== null,
    };
  });

  const chartData = filterByDateRange(allChartData, dateRange);

  // Brush ref for performance
  const brushRef = React.useRef({ startIndex: Math.max(0, chartData.length - 10), endIndex: chartData.length - 1, dataLength: chartData.length });
  if (brushRef.current.dataLength !== chartData.length) {
    brushRef.current = { startIndex: Math.max(0, chartData.length - 10), endIndex: chartData.length - 1, dataLength: chartData.length };
  }
  const renderedBrushRef = React.useRef({ startIndex: brushRef.current.startIndex, endIndex: brushRef.current.endIndex });
  const brushDirtyRef = React.useRef(false);
  const [brushVersion, setBrushVersion] = React.useState(0);
  void brushVersion;
  React.useEffect(() => {
    const handlePointerUp = () => {
      if (!brushDirtyRef.current) return;
      brushDirtyRef.current = false;
      if (
        brushRef.current.startIndex !== renderedBrushRef.current.startIndex ||
        brushRef.current.endIndex !== renderedBrushRef.current.endIndex
      ) {
        renderedBrushRef.current = { startIndex: brushRef.current.startIndex, endIndex: brushRef.current.endIndex };
        setBrushVersion((v) => v + 1);
      }
    };
    document.addEventListener("pointerup", handlePointerUp);
    return () => document.removeEventListener("pointerup", handlePointerUp);
  }, []);

  const visibleData = chartData.slice(brushRef.current.startIndex, brushRef.current.endIndex + 1);

  // Y-axis domain
  const allValues = chartData.map((d) => d.value).filter((v): v is number => v != null);
  const activeRefValues: number[] = [];
  if (refMode === "general") {
    if (refMin != null) activeRefValues.push(refMin);
    if (refMax != null) activeRefValues.push(refMax);
  } else {
    for (const d of chartData) {
      if (d.refMin != null) activeRefValues.push(d.refMin);
      if (d.refMax != null) activeRefValues.push(d.refMax);
    }
  }
  const rawYMin = Math.min(...allValues, ...activeRefValues);
  const rawYMax = Math.max(...allValues, ...activeRefValues);
  const yPadding = (rawYMax - rawYMin) * 0.15 || 0.5;
  const yDomain: [number, number] = [
    Math.max(0, Math.floor((rawYMin - yPadding) * 100) / 100),
    Math.ceil((rawYMax + yPadding) * 100) / 100,
  ];

  // Per-doc ref bands from visible data
  type RefBand = { y1: number; y2: number; key: number; rawMin: number | null; rawMax: number | null };
  const perDocRefBands = (() => {
    const seen = new Map<string, RefBand>();
    for (const d of visibleData) {
      if (d.refMin == null && d.refMax == null) continue;
      const rKey = `${d.refMin ?? ""}:${d.refMax ?? ""}`;
      if (!seen.has(rKey)) {
        seen.set(rKey, { y1: d.refMin ?? yDomain[0], y2: d.refMax ?? yDomain[1], key: seen.size, rawMin: d.refMin, rawMax: d.refMax });
      }
    }
    return [...seen.values()];
  })();

  // General ref from visible data
  const visibleRefMins = visibleData.map((d) => d.refMin).filter((v): v is number => v != null);
  const visibleRefMaxs = visibleData.map((d) => d.refMax).filter((v): v is number => v != null);
  const visibleRefMin = visibleRefMins.length > 0 ? Math.min(...visibleRefMins) : undefined;
  const visibleRefMax = visibleRefMaxs.length > 0 ? Math.max(...visibleRefMaxs) : undefined;

  const displayUnit = chartData[0]?.unit ?? "";

  const renderDot = React.useCallback((dotProps: Record<string, unknown>) => {
    const cx = dotProps.cx as number;
    const cy = dotProps.cy as number;
    const val = dotProps.value as number | undefined;
    const idx = dotProps.index as number;
    const pl = dotProps.payload as Record<string, unknown>;
    const status = (pl as { dotStatus?: string }).dotStatus ?? "normal";
    const isAbnormal = status === "abnormal" || status === "borderline";
    const pointColor = isAbnormal ? ABNORMAL_RED : "var(--foreground)";
    const displayVal = val != null ? (val % 1 === 0 ? String(val) : val.toFixed(1)) : "";
    const dotRefKey = `${(pl.refMin as number | null) ?? ""}:${(pl.refMax as number | null) ?? ""}`;
    const isDimmed = hoveredDotIndex != null && hoveredDotIndex !== idx;
    return (
      <g
        key={idx}
        style={{ cursor: "pointer", opacity: isDimmed ? 0.25 : 1, transition: "opacity 0.15s" }}
        onMouseEnter={() => {
          setHoveredDotIndex(idx);
          setHoveredRefKey(dotRefKey);
          popoverRef.current?.show({ data: pl });
        }}
        onMouseLeave={() => {
          setHoveredDotIndex(null);
          setHoveredRefKey(null);
          popoverRef.current?.hide();
        }}
        onClick={(e) => {
          e.stopPropagation();
          const docId = pl.documentId as string;
          const labId = pl.labId as string;
          if (onDotClick) {
            onDotClick(docId, labId);
          } else {
            window.open(`/dashboard/documents/${docId}?highlight=${labId}`, "_blank");
          }
        }}
      >
        <circle cx={cx} cy={cy} r={20} fill="transparent" />
        <circle cx={cx} cy={cy} r={4.5} fill={pointColor} stroke="var(--background)" strokeWidth={2} />
        <text fill={pointColor} x={cx} y={cy - 12} textAnchor="middle" fontSize={12} fontWeight={600}>
          {displayVal}
        </text>
      </g>
    );
  }, [hoveredDotIndex, onDotClick]);

  const chartConfig = {
    value: { label: selectedTest, color: "var(--foreground)" },
  } satisfies ChartConfig;

  if (!selectedTest) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          <IconChartLine className="h-6 w-6 mx-auto mb-2 opacity-50" />
          <p className="text-sm">{t("healthData.trends.explorerDesc")}</p>
        </CardContent>
      </Card>
    );
  }

  const latestPoint = chartData[chartData.length - 1];
  const latestStatus = (latestPoint as Record<string, unknown> | undefined)?.dotStatus as string | undefined ?? "normal";
  const isLatestAbnormal = latestStatus === "abnormal" || latestStatus === "borderline";

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">{selectedTest}</CardTitle>
            {isLatestAbnormal && (
              <span className="text-[9px] rounded px-1.5 py-0.5 font-medium" style={{ color: ABNORMAL_RED, border: `1px solid ${ABNORMAL_RED}30` }}>
                {t("healthData.abnormal")}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
          {displayUnit && <span>{displayUnit}</span>}
          {chartData.length > 0 && (
            <>
              {displayUnit && <span className="text-border">·</span>}
              <span>{chartData.length} {t("healthData.results")}</span>
            </>
          )}
        </div>

        <div className="flex items-center justify-between mt-2.5 flex-wrap gap-2">
          <div className="flex items-center gap-1">
            <div className="flex items-center rounded-md border border-border/60 p-0.5">
              <button
                type="button"
                className={cn(
                  "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  refMode === "per-doc" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                )}
                onClick={() => setRefMode("per-doc")}
              >
                {t("healthData.trends.perDocument")}
              </button>
              <button
                type="button"
                className={cn(
                  "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  refMode === "general" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                )}
                onClick={() => setRefMode("general")}
              >
                {t("healthData.trends.combined")}
              </button>
            </div>
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-[240px] text-xs space-y-1.5">
                  <p><span className="font-semibold">{t("healthData.trends.perDocument")}</span> — {t("healthData.trends.perDocumentDesc")}</p>
                  <p><span className="font-semibold">{t("healthData.trends.combined")}</span> — {t("healthData.trends.combinedDesc")}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          <DateRangePills value={dateRange} onChange={setDateRange} />
        </div>
      </CardHeader>

      <CardContent>
        {chartData.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            {allChartData.length > 0 ? t("healthData.trends.noData") : t("healthData.trends.noValues")}
          </p>
        ) : (
          <div ref={chartContainerRef} className="relative overflow-visible">
            <ChartContainer config={chartConfig} className={cn("aspect-auto w-full rounded-lg bg-muted/40", isMobile ? "h-[220px]" : "h-[280px]")}>
              <LineChart data={chartData} margin={{ top: 28, right: 36, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--foreground)" strokeOpacity={0.06} />
                {refMode === "per-doc" && perDocRefBands.map((band) => {
                  const bandKey = `${band.rawMin ?? ""}:${band.rawMax ?? ""}`;
                  const isHovered = hoveredRefKey != null && hoveredRefKey === bandKey;
                  const isHidden = hoveredRefKey != null && !isHovered;
                  if (isHidden) return null;
                  const refLabel = band.rawMin != null && band.rawMax != null
                    ? `${band.rawMin}–${band.rawMax}`
                    : band.rawMin != null ? `> ${band.rawMin}` : `< ${band.rawMax}`;
                  return (
                    <ReferenceArea
                      key={band.key}
                      y1={band.y1}
                      y2={band.y2}
                      fill="var(--foreground)"
                      fillOpacity={isHovered ? 0.08 : 0.04}
                      stroke="var(--foreground)"
                      strokeOpacity={isHovered ? 0.4 : 0.15}
                      strokeDasharray="3 3"
                      label={isHovered ? { value: refLabel, position: "insideTopRight", fontSize: 11, fill: "var(--muted-foreground)" } : undefined}
                    />
                  );
                })}
                {refMode === "general" && (visibleRefMin !== undefined || visibleRefMax !== undefined) && (
                  <ReferenceArea
                    y1={visibleRefMin ?? yDomain[0]}
                    y2={visibleRefMax ?? yDomain[1]}
                    fill="var(--foreground)"
                    fillOpacity={0.04}
                    stroke="var(--foreground)"
                    strokeOpacity={0.25}
                    strokeDasharray="3 3"
                    label={{ value: `${visibleRefMin ?? "—"}–${visibleRefMax ?? "—"}`, position: "insideTopRight", fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                )}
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
                  domain={yDomain}
                  tick={{ fontSize: 12, fill: "var(--foreground)", fillOpacity: 0.5 }}
                  tickFormatter={(v: number) => {
                    if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
                    if (v % 1 === 0) return String(v);
                    return v.toFixed(1);
                  }}
                />
                <Line
                  dataKey="value"
                  type="monotone"
                  stroke="var(--foreground)"
                  strokeWidth={1.5}
                  dot={renderDot}
                  activeDot={false}
                  isAnimationActive={false}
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
                      brushDirtyRef.current = true;
                    }}
                  />
                )}
              </LineChart>
            </ChartContainer>
            {!isMobile && chartData.length >= 2 && (
              <p className="text-[10px] text-muted-foreground/60 text-center mt-1">{t("healthData.trends.dragToSelect")}</p>
            )}
            <DotPopover ref={popoverRef} containerRef={chartContainerRef} t={t} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
