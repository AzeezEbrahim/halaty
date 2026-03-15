"use client";

import * as React from "react";
import {
  IconFlask,
  IconHeartbeat,
  IconTrendingUp,
  IconTrendingDown,
  IconArrowRight,
} from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardHeader } from "@workspace/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import type { ProfileLabResult, ProfileVitalResult } from "@/hooks/use-health-trends";
import { groupLabsByTest, groupVitalsByType, formatVitalType } from "@/hooks/use-health-trends";
import { useIsMobile } from "@/hooks/use-mobile";

export function TrendTable({
  labs,
  vitals,
  selectedItem,
  onSelectItem,
  activeTab,
  onTabChange,
  t,
}: {
  labs: ProfileLabResult[];
  vitals: ProfileVitalResult[];
  selectedItem: string;
  onSelectItem: (name: string) => void;
  activeTab: "labs" | "vitals";
  onTabChange: (tab: string) => void;
  t: (key: string) => string;
}) {
  const isMobile = useIsMobile();
  const labGrouped = React.useMemo(() => groupLabsByTest(labs), [labs]);
  const vitalGrouped = React.useMemo(() => groupVitalsByType(vitals), [vitals]);

  // Build lab summary rows
  const labRows = React.useMemo(() => {
    const rows: {
      key: string;
      lastValue: number;
      lastUnit: string;
      status: "normal" | "abnormal" | "unknown";
      trendDirection: "up" | "down" | "stable" | null;
      refRange: string;
      count: number;
    }[] = [];

    for (const [testName, results] of labGrouped) {
      if (results.length === 0) continue;
      const sorted = [...results].sort((a, b) => (a.test_date ?? "").localeCompare(b.test_date ?? ""));
      const last = sorted[sorted.length - 1]!;
      const lastDisplayValue = last.normalized_value ?? last.value;
      const lastDisplayUnit = last.canonical_unit || last.unit;

      const status: "normal" | "abnormal" | "unknown" = last.is_abnormal
        ? "abnormal"
        : (last.reference_min !== null && last.reference_max !== null ? "normal" : "unknown");

      let trendDirection: "up" | "down" | "stable" | null = null;
      if (sorted.length >= 2) {
        const prev = sorted[sorted.length - 2]!;
        const diff = lastDisplayValue - (prev.normalized_value ?? prev.value);
        if (Math.abs(diff) < 0.001) trendDirection = "stable";
        else if (diff > 0) trendDirection = "up";
        else trendDirection = "down";
      }

      const refEntry = [...sorted].reverse().find((l) => l.reference_min !== null || l.reference_max !== null);
      const refRange = refEntry?.reference_min != null && refEntry?.reference_max != null
        ? `${refEntry.reference_min}–${refEntry.reference_max}`
        : refEntry?.reference_max != null ? `< ${refEntry.reference_max}`
        : refEntry?.reference_min != null ? `> ${refEntry.reference_min}` : "—";

      rows.push({
        key: testName,
        lastValue: lastDisplayValue,
        lastUnit: lastDisplayUnit,
        status,
        trendDirection,
        refRange,
        count: results.length,
      });
    }
    return rows.sort((a, b) => a.key.localeCompare(b.key));
  }, [labGrouped]);

  // Build vital summary rows
  const vitalRows = React.useMemo(() => {
    const rows: {
      key: string;
      displayName: string;
      lastValue: number;
      lastUnit: string;
      trendDirection: "up" | "down" | "stable" | null;
      count: number;
    }[] = [];

    for (const [vitalType, results] of vitalGrouped) {
      if (results.length === 0) continue;
      const sorted = [...results].sort((a, b) => (a.measurement_date ?? "").localeCompare(b.measurement_date ?? ""));
      const last = sorted[sorted.length - 1]!;
      const lastVal = Number(last.value_primary);

      let trendDirection: "up" | "down" | "stable" | null = null;
      if (sorted.length >= 2) {
        const prev = sorted[sorted.length - 2]!;
        const diff = lastVal - Number(prev.value_primary);
        if (Math.abs(diff) < 0.001) trendDirection = "stable";
        else if (diff > 0) trendDirection = "up";
        else trendDirection = "down";
      }

      rows.push({
        key: vitalType,
        displayName: formatVitalType(vitalType),
        lastValue: lastVal,
        lastUnit: last.unit,
        trendDirection,
        count: results.length,
      });
    }
    return rows.sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [vitalGrouped]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <Tabs value={activeTab} onValueChange={onTabChange}>
          <TabsList className="h-8">
            <TabsTrigger value="labs" className="text-xs px-3 h-6">
              <IconFlask className="h-3 w-3 me-1" />
              {t("healthData.trends.labs")} ({labRows.length})
            </TabsTrigger>
            <TabsTrigger value="vitals" className="text-xs px-3 h-6">
              <IconHeartbeat className="h-3 w-3 me-1" />
              {t("healthData.trends.vitals")} ({vitalRows.length})
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent className="p-0 max-h-[300px] overflow-y-auto">
        {activeTab === "labs" ? (
          labRows.length === 0 ? (
            <div className="py-6 text-center text-muted-foreground text-sm">
              {t("healthData.noLabResults")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10">
                  <TableRow className="bg-card">
                    <TableHead className="text-[11px] w-[120px] bg-card">{t("healthData.trends.test")}</TableHead>
                    <TableHead className="text-[11px] w-[80px] bg-card">{t("healthData.trends.lastValue")}</TableHead>
                    <TableHead className="text-[11px] w-[60px] bg-card">{t("healthData.trends.status")}</TableHead>
                    {!isMobile && (
                      <>
                        <TableHead className="text-[11px] w-[50px] bg-card">{t("healthData.trends.trend")}</TableHead>
                        <TableHead className="text-[11px] w-[60px] bg-card">{t("healthData.trends.refRange")}</TableHead>
                        <TableHead className="text-[11px] w-[40px] text-end bg-card">{t("healthData.trends.count")}</TableHead>
                      </>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {labRows.map((row) => (
                    <TableRow
                      key={row.key}
                      className={`cursor-pointer transition-colors ${selectedItem === row.key ? "bg-primary/10" : "hover:bg-muted/50"}`}
                      onClick={() => onSelectItem(row.key)}
                    >
                      <TableCell className="text-xs font-medium max-w-[120px] truncate" title={row.key}>
                        {row.key}
                        {isMobile && <span className="text-muted-foreground font-normal ms-1">({row.count})</span>}
                      </TableCell>
                      <TableCell className="text-xs font-mono max-w-[80px] truncate" title={`${row.lastValue % 1 === 0 ? row.lastValue : row.lastValue.toFixed(2)} ${row.lastUnit}`}>
                        {row.lastValue % 1 === 0 ? row.lastValue : row.lastValue.toFixed(2)} {row.lastUnit}
                      </TableCell>
                      <TableCell className="text-xs">
                        {row.status === "abnormal" ? (
                          <Badge variant="destructive" className="text-[9px] px-1">{t("healthData.abnormal")}</Badge>
                        ) : row.status === "normal" ? (
                          <Badge variant="secondary" className="text-[9px] px-1">{t("healthData.trends.normal")}</Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      {!isMobile && (
                        <>
                          <TableCell className="text-xs">
                            <TrendIcon direction={row.trendDirection} />
                          </TableCell>
                          <TableCell className="text-xs font-mono text-muted-foreground">{row.refRange}</TableCell>
                          <TableCell className="text-xs text-end text-muted-foreground">{row.count}</TableCell>
                        </>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        ) : (
          vitalRows.length === 0 ? (
            <div className="py-6 text-center text-muted-foreground text-sm">
              {t("healthData.vitals.noVitals")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10">
                  <TableRow className="bg-card">
                    <TableHead className="text-[11px] w-[120px] bg-card">{t("healthData.trends.vital")}</TableHead>
                    <TableHead className="text-[11px] w-[80px] bg-card">{t("healthData.trends.lastValue")}</TableHead>
                    {!isMobile && (
                      <TableHead className="text-[11px] w-[50px] bg-card">{t("healthData.trends.trend")}</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vitalRows.map((row) => (
                    <TableRow
                      key={row.key}
                      className={`cursor-pointer transition-colors ${selectedItem === row.key ? "bg-primary/10" : "hover:bg-muted/50"}`}
                      onClick={() => onSelectItem(row.key)}
                    >
                      <TableCell className="text-xs font-medium max-w-[120px] truncate" title={row.displayName}>
                        {row.displayName}
                        <span className="text-muted-foreground font-normal ms-1">({row.count})</span>
                      </TableCell>
                      <TableCell className="text-xs font-mono max-w-[80px] truncate" title={`${row.lastValue % 1 === 0 ? row.lastValue : row.lastValue.toFixed(1)} ${row.lastUnit}`}>
                        {row.lastValue % 1 === 0 ? row.lastValue : row.lastValue.toFixed(1)} {row.lastUnit}
                      </TableCell>
                      {!isMobile && (
                        <TableCell className="text-xs">
                          <TrendIcon direction={row.trendDirection} />
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        )}
      </CardContent>
    </Card>
  );
}

function TrendIcon({ direction }: { direction: "up" | "down" | "stable" | null }) {
  if (direction === "up") return <IconTrendingUp className="h-3.5 w-3.5 text-red-500" />;
  if (direction === "down") return <IconTrendingDown className="h-3.5 w-3.5 text-green-500" />;
  if (direction === "stable") return <IconArrowRight className="h-3.5 w-3.5 text-muted-foreground" />;
  return <span className="text-muted-foreground">—</span>;
}
