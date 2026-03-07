"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IconActivity,
  IconAlertTriangle,
  IconChartLine,
  IconFileText,
  IconHeart,
  IconSearch,
  IconTrendingUp,
  IconChevronRight,
  IconPill,
  IconStethoscope,
  IconSparkles,
} from "@tabler/icons-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@workspace/ui/components/chart";
import { cn } from "@workspace/ui/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Input } from "@workspace/ui/components/input";
import { Badge } from "@workspace/ui/components/badge";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import type { Profile } from "@/lib/queries/profile";
import type { LabResultWithDocument, VitalSign, LabTrend, DiagnosisWithDocument } from "@/lib/queries/health-data";
import type { Tables } from "@workspace/supabase/types";
import { useLocale } from "@/components/providers/locale-provider";

type Medication = Tables<"medications">;

interface HealthDataPageClientProps {
  profiles: Profile[];
  activeProfile: Profile | null;
  labResults: LabResultWithDocument[];
  testNames: string[];
  stats: {
    totalLabResults: number;
    abnormalResults: number;
    recentTestNames: string[];
    totalVitalSigns: number;
    vitalTypes: string[];
    totalMedications: number;
    totalDiagnoses: number;
    needsReviewCount: number;
  };
  vitalSigns: VitalSign[];
  diagnoses: DiagnosisWithDocument[];
  medications: Medication[];
}

// Format date for display
function formatDate(dateString: string | null, locale: string = "en", noDateText: string = "No date"): string {
  if (!dateString) return noDateText;
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// Format date for chart axis
function formatChartDate(dateString: string, locale: string = "en"): string {
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    month: "short",
    day: "numeric",
  });
}

// Format frequency for display
function formatFrequency(unit: string | null, count: number | null): string {
  if (!unit) return "";
  if (unit === "as_needed") return "As needed";
  if (!count) return "";
  if (count === 1) {
    const labels: Record<string, string> = { hour: "Hourly", day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" };
    return labels[unit] ?? unit;
  }
  const plurals: Record<string, string> = { hour: "hours", day: "days", week: "weeks", month: "months", year: "years" };
  return `Every ${count} ${plurals[unit] ?? unit}`;
}

export function HealthDataPageClient({
  labResults,
  testNames,
  stats,
  vitalSigns,
  diagnoses,
  medications,
}: HealthDataPageClientProps) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedTest, setSelectedTest] = React.useState<string>(testNames[0] || "");
  const [trendData, setTrendData] = React.useState<LabTrend | null>(null);
  const [isLoadingTrend, setIsLoadingTrend] = React.useState(false);

  // Fetch trend data when test selection changes
  React.useEffect(() => {
    if (!selectedTest) {
      setTrendData(null);
      return;
    }

    setIsLoadingTrend(true);

    // Compute trend from existing lab results
    const testResults = labResults
      .filter((r) => r.test_name === selectedTest && r.test_date)
      .sort((a, b) => {
        const dateA = new Date(a.test_date!);
        const dateB = new Date(b.test_date!);
        return dateA.getTime() - dateB.getTime();
      });

    if (testResults.length > 0) {
      const firstResult = testResults[0]!;
      setTrendData({
        testName: selectedTest,
        unit: firstResult.unit,
        referenceMin: firstResult.reference_min ? Number(firstResult.reference_min) : null,
        referenceMax: firstResult.reference_max ? Number(firstResult.reference_max) : null,
        dataPoints: testResults.map((r) => ({
          date: r.test_date!,
          value: Number(r.value),
          isAbnormal: r.is_abnormal,
          documentId: r.document_id,
        })),
      });
    } else {
      setTrendData(null);
    }

    setIsLoadingTrend(false);
  }, [selectedTest, labResults]);

  // Filter lab results by search
  const filteredResults = React.useMemo(() => {
    if (!searchQuery) return labResults;
    const query = searchQuery.toLowerCase();
    return labResults.filter(
      (r) =>
        r.test_name.toLowerCase().includes(query) ||
        r.document?.title?.toLowerCase().includes(query) ||
        r.document?.hospital_name?.toLowerCase().includes(query)
    );
  }, [labResults, searchQuery]);

  // Group results by test name for better display
  const groupedResults = React.useMemo(() => {
    const groups: Record<string, LabResultWithDocument[]> = {};
    filteredResults.forEach((result) => {
      const key = result.test_name;
      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key]!.push(result);
    });
    return groups;
  }, [filteredResults]);

  const totalEntities = stats.totalLabResults + stats.totalVitalSigns + stats.totalMedications + stats.totalDiagnoses;

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <IconActivity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">{t("healthData.title")}</h1>
            <p className="text-sm text-muted-foreground">
              {t("healthData.subtitle")}
            </p>
          </div>
        </div>
        {totalEntities > 0 && (
          <Badge variant="outline" className="gap-1.5 text-xs self-start sm:self-auto">
            <IconSparkles className="h-3 w-3" />
            {t("healthData.totalExtracted").replace("{count}", String(totalEntities))}
          </Badge>
        )}
      </div>

      {/* Stats Cards — 4 key metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">{t("healthData.stats.labResults")}</CardTitle>
            <IconFileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalLabResults}</div>
            <p className="text-xs text-muted-foreground">{t("healthData.stats.extractedFromDocs")}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">{t("healthData.stats.abnormalResults")}</CardTitle>
            <IconAlertTriangle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">{stats.abnormalResults}</div>
            <p className="text-xs text-muted-foreground">
              {stats.totalLabResults > 0
                ? t("healthData.stats.ofTotal").replace("{percent}", String(Math.round((stats.abnormalResults / stats.totalLabResults) * 100)))
                : t("healthData.stats.noResultsYet")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">{t("healthData.stats.vitalSigns")}</CardTitle>
            <IconHeart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalVitalSigns}</div>
            <p className="text-xs text-muted-foreground">
              {t("healthData.stats.typesTracked").replace("{count}", String(stats.vitalTypes.length))}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">{t("healthData.stats.medications")} & {t("healthData.stats.diagnoses")}</CardTitle>
            <IconPill className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalMedications + stats.totalDiagnoses}</div>
            <p className="text-xs text-muted-foreground">{t("healthData.stats.aiExtracted")}</p>
          </CardContent>
        </Card>
      </div>

      {/* Trend Chart — full width */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <IconTrendingUp className="h-5 w-5 text-primary" />
              <CardTitle>{t("healthData.trends.title")}</CardTitle>
            </div>
            <div className="w-[200px]">
              <Select value={selectedTest} onValueChange={setSelectedTest}>
                <SelectTrigger>
                  <SelectValue placeholder={t("healthData.trends.selectTest")} />
                </SelectTrigger>
                <SelectContent>
                  {testNames.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <CardDescription>{t("healthData.trends.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Chart */}
          {isLoadingTrend ? (
            <div className="h-[300px] flex items-center justify-center text-muted-foreground">
              {t("healthData.trends.loading")}
            </div>
          ) : trendData && trendData.dataPoints.length >= 2 ? (
            <ChartContainer
              config={{
                value: {
                  label: trendData.testName,
                  color: "hsl(var(--primary))",
                },
              } satisfies ChartConfig}
              className="h-[300px]"
            >
              <LineChart
                data={trendData.dataPoints.map((d) => ({
                  ...d,
                  date: formatChartDate(d.date, locale),
                }))}
                margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  tick={{ fontSize: 12 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12 }}
                  domain={["auto", "auto"]}
                />
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      hideLabel
                      formatter={(value, name, item) => (
                        <div className="flex items-center gap-2">
                          <div
                            className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                            style={{
                              backgroundColor: item.payload.isAbnormal
                                ? "hsl(var(--destructive))"
                                : "hsl(var(--primary))",
                            }}
                          />
                          <span className="text-muted-foreground">{trendData.testName}</span>
                          <span className="font-mono font-medium tabular-nums ms-auto">
                            {value} {trendData.unit}
                          </span>
                        </div>
                      )}
                    />
                  }
                />
                {/* Reference range lines */}
                {trendData.referenceMin !== null && (
                  <ReferenceLine
                    y={trendData.referenceMin}
                    stroke="hsl(var(--muted-foreground))"
                    strokeDasharray="5 5"
                    label={{ value: t("healthData.trends.min"), position: "right", fontSize: 10 }}
                  />
                )}
                {trendData.referenceMax !== null && (
                  <ReferenceLine
                    y={trendData.referenceMax}
                    stroke="hsl(var(--muted-foreground))"
                    strokeDasharray="5 5"
                    label={{ value: t("healthData.trends.max"), position: "right", fontSize: 10 }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="value"
                  name={trendData.testName}
                  stroke="var(--color-value)"
                  strokeWidth={2}
                  dot={(props) => {
                    const { cx, cy, payload, index } = props;
                    return (
                      <circle
                        key={`dot-${index}`}
                        cx={cx}
                        cy={cy}
                        r={4}
                        fill={
                          payload.isAbnormal
                            ? "hsl(var(--destructive))"
                            : "hsl(var(--primary))"
                        }
                        stroke="hsl(var(--background))"
                        strokeWidth={2}
                        style={{ cursor: "pointer" }}
                        onClick={() => {
                          if (payload.documentId) {
                            router.push(`/dashboard/documents/${payload.documentId}`);
                          }
                        }}
                      />
                    );
                  }}
                  activeDot={(props: unknown) => {
                    const { cx, cy, payload, index } = props as { cx: number; cy: number; payload: Record<string, unknown>; index: number };
                    return (
                      <circle
                        key={`active-${index}`}
                        cx={cx}
                        cy={cy}
                        r={6}
                        fill={
                          payload.isAbnormal
                            ? "hsl(var(--destructive))"
                            : "hsl(var(--primary))"
                        }
                        stroke="hsl(var(--background))"
                        strokeWidth={2}
                        style={{ cursor: "pointer" }}
                        onClick={() => {
                          if (payload.documentId) {
                            router.push(`/dashboard/documents/${payload.documentId}`);
                          }
                        }}
                      />
                    );
                  }}
                />
              </LineChart>
            </ChartContainer>
          ) : trendData && trendData.dataPoints.length === 1 ? (
            <div className="h-[300px] flex flex-col items-center justify-center text-muted-foreground text-center">
              <IconChartLine className="h-10 w-10 mb-3 opacity-50" />
              <p className="text-sm">{t("healthData.trends.oneDataPoint")}</p>
              <p className="text-xs">{t("healthData.trends.needMore")}</p>
            </div>
          ) : (
            <div className="h-[300px] flex flex-col items-center justify-center text-muted-foreground text-center">
              <IconChartLine className="h-10 w-10 mb-3 opacity-50" />
              <p className="text-sm">{t("healthData.trends.selectTest")}</p>
              <p className="text-xs">{t("healthData.trends.description")}</p>
            </div>
          )}

          {/* Reference range legend */}
          {trendData && (trendData.referenceMin !== null || trendData.referenceMax !== null) && (
            <div className="flex items-center gap-4 text-xs text-muted-foreground justify-center">
              <span>{t("healthData.trends.referenceRange")}:</span>
              <span>
                {trendData.referenceMin ?? "—"} - {trendData.referenceMax ?? "—"} {trendData.unit}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Content — Tabbed Interface */}
      <Tabs defaultValue="lab-results" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="lab-results" className="gap-1.5">
            <IconFileText className="h-4 w-4" />
            <span className="hidden sm:inline">{t("healthData.stats.labResults")}</span>
          </TabsTrigger>
          <TabsTrigger value="vital-signs" className="gap-1.5">
            <IconHeart className="h-4 w-4" />
            <span className="hidden sm:inline">{t("healthData.vitals.title")}</span>
          </TabsTrigger>
          <TabsTrigger value="medications" className="gap-1.5">
            <IconPill className="h-4 w-4" />
            <span className="hidden sm:inline">{t("healthData.medications.title")}</span>
          </TabsTrigger>
          <TabsTrigger value="diagnoses" className="gap-1.5">
            <IconStethoscope className="h-4 w-4" />
            <span className="hidden sm:inline">{t("healthData.diagnoses.title")}</span>
          </TabsTrigger>
        </TabsList>

        {/* Lab Results Tab */}
        <TabsContent value="lab-results" className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="relative flex-1 max-w-sm">
              <IconSearch className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("healthData.searchPlaceholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="ps-9"
              />
            </div>
            <Badge variant="secondary">{filteredResults.length} {t("healthData.results")}</Badge>
          </div>

          <Tabs defaultValue="all">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="all">{t("healthData.tabs.all")}</TabsTrigger>
              <TabsTrigger value="abnormal" className="text-destructive">
                {t("healthData.tabs.abnormal")}
              </TabsTrigger>
              <TabsTrigger value="grouped">{t("healthData.tabs.byTest")}</TabsTrigger>
            </TabsList>

            <ScrollArea className="h-[500px] mt-4">
              <TabsContent value="all" className="mt-0 space-y-2">
                {filteredResults.length === 0 ? (
                  <EmptyState
                    message={t("healthData.noLabResults")}
                    description={t("healthData.noLabResultsDesc")}
                  />
                ) : (
                  filteredResults.map((result) => (
                    <LabResultItem key={result.id} result={result} locale={locale} noDateText={t("healthData.noDate")} criticalText={t("healthData.critical")} abnormalText={t("healthData.abnormal")} refText={t("healthData.ref")} />
                  ))
                )}
              </TabsContent>

              <TabsContent value="abnormal" className="mt-0 space-y-2">
                {filteredResults.filter((r) => r.is_abnormal).length === 0 ? (
                  <EmptyState
                    message={t("healthData.noAbnormalResults")}
                    description={t("healthData.allInRange")}
                  />
                ) : (
                  filteredResults
                    .filter((r) => r.is_abnormal)
                    .map((result) => (
                      <LabResultItem key={result.id} result={result} locale={locale} noDateText={t("healthData.noDate")} criticalText={t("healthData.critical")} abnormalText={t("healthData.abnormal")} refText={t("healthData.ref")} />
                    ))
                )}
              </TabsContent>

              <TabsContent value="grouped" className="mt-0 space-y-4">
                {Object.entries(groupedResults).length === 0 ? (
                  <EmptyState
                    message={t("healthData.noLabResults")}
                    description={t("healthData.noLabResultsDesc")}
                  />
                ) : (
                  Object.entries(groupedResults).map(([testName, results]) => (
                    <div key={testName} className="space-y-2">
                      <div className="flex items-center justify-between px-2">
                        <span className="text-sm font-medium">{testName}</span>
                        <Badge variant="outline">{results.length}</Badge>
                      </div>
                      {results.map((result) => (
                        <LabResultItem key={result.id} result={result} compact locale={locale} noDateText={t("healthData.noDate")} criticalText={t("healthData.critical")} abnormalText={t("healthData.abnormal")} refText={t("healthData.ref")} />
                      ))}
                    </div>
                  ))
                )}
              </TabsContent>
            </ScrollArea>
          </Tabs>
        </TabsContent>

        {/* Vital Signs Tab */}
        <TabsContent value="vital-signs">
          <ScrollArea className="h-[500px]">
            {vitalSigns.length === 0 ? (
              <EmptyState
                message={t("healthData.vitals.title")}
                description={t("healthData.stats.typesTracked").replace("{count}", "0")}
                icon={<IconHeart className="h-10 w-10 mx-auto mb-3 opacity-50" />}
              />
            ) : (
              <div className="space-y-2">
                {vitalSigns.map((vital) => (
                  <div
                    key={vital.id}
                    className="flex items-center justify-between p-3 rounded-lg border"
                  >
                    <div>
                      <p className="text-sm font-medium capitalize">
                        {vital.vital_type.replace(/_/g, " ")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(vital.measurement_date, locale, t("healthData.noDate"))}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="text-sm font-medium">
                        {vital.value_primary}
                        {vital.value_secondary && `/${vital.value_secondary}`}
                      </p>
                      <p className="text-xs text-muted-foreground">{vital.unit}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </TabsContent>

        {/* Medications Tab */}
        <TabsContent value="medications">
          <ScrollArea className="h-[500px]">
            {medications.length === 0 ? (
              <EmptyState
                message={t("healthData.medications.empty")}
                description={t("healthData.medications.emptyDesc")}
                icon={<IconPill className="h-10 w-10 mx-auto mb-3 opacity-50" />}
              />
            ) : (
              <div className="space-y-2">
                {medications.map((med) => (
                  <div
                    key={med.id}
                    className="flex items-center gap-3 p-3 rounded-lg border"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary shrink-0">
                      <IconPill className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium truncate">{med.name}</p>
                        {med.ai_suggested && !med.user_confirmed && (
                          <Badge variant="outline" className="text-[10px] h-5 gap-1 shrink-0">
                            <IconSparkles className="h-2.5 w-2.5" />
                            {t("healthData.medications.aiSuggested")}
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                        {med.dosage_amount && (
                          <span>{med.dosage_amount} {med.dosage_unit}</span>
                        )}
                        {med.frequency_unit && (
                          <>
                            <span className="text-muted-foreground/50">·</span>
                            <span className="capitalize">{formatFrequency(med.frequency_unit, med.frequency_count)}</span>
                          </>
                        )}
                      </div>
                    </div>
                    {med.source_document_id && (
                      <Link href={`/dashboard/documents/${med.source_document_id}`}>
                        <IconChevronRight className="h-4 w-4 text-muted-foreground shrink-0 rtl:rotate-180" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </TabsContent>

        {/* Diagnoses Tab */}
        <TabsContent value="diagnoses">
          <ScrollArea className="h-[500px]">
            {diagnoses.length === 0 ? (
              <EmptyState
                message={t("healthData.diagnoses.empty")}
                description={t("healthData.diagnoses.emptyDesc")}
                icon={<IconStethoscope className="h-10 w-10 mx-auto mb-3 opacity-50" />}
              />
            ) : (
              <div className="space-y-2">
                {diagnoses.map((diag) => (
                  <Link key={diag.id} href={`/dashboard/documents/${diag.document_id}`}>
                    <div
                      className={cn(
                        "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors hover:bg-muted/50",
                        diag.needs_review && "border-amber-500/50 bg-amber-500/5"
                      )}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium truncate">{diag.name}</p>
                          {diag.needs_review && (
                            <Badge variant="outline" className="text-[10px] h-5 border-amber-500/50 text-amber-600 shrink-0">
                              {t("healthData.diagnoses.needsReview")}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                          {diag.diagnosis_code && (
                            <span className="font-mono">{diag.code_system}: {diag.diagnosis_code}</span>
                          )}
                          {diag.diagnosis_date && (
                            <>
                              {diag.diagnosis_code && <span className="text-muted-foreground/50">·</span>}
                              <span>{formatDate(diag.diagnosis_date, locale, t("healthData.noDate"))}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="text-end shrink-0">
                        {diag.extraction_confidence != null && (
                          <ConfidenceBadge confidence={Number(diag.extraction_confidence)} />
                        )}
                        {diag.document?.hospital_name && (
                          <p className="text-xs text-muted-foreground truncate max-w-[100px] mt-0.5">
                            {diag.document.hospital_name}
                          </p>
                        )}
                      </div>
                      <IconChevronRight className="h-4 w-4 text-muted-foreground shrink-0 rtl:rotate-180" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// Confidence badge
function ConfidenceBadge({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100);
  const variant = pct >= 65 ? "default" : pct >= 40 ? "secondary" : "outline";
  return (
    <Badge variant={variant} className="text-[10px] h-5 font-mono">
      {pct}%
    </Badge>
  );
}

// Lab Result Item Component
function LabResultItem({
  result,
  compact = false,
  locale = "en",
  noDateText = "No date",
  criticalText = "Critical",
  abnormalText = "Abnormal",
  refText = "Ref",
}: {
  result: LabResultWithDocument;
  compact?: boolean;
  locale?: string;
  noDateText?: string;
  criticalText?: string;
  abnormalText?: string;
  refText?: string;
}) {
  const displayValue = result.normalized_value ?? result.value;
  const displayUnit = result.normalized_value != null ? (result.canonical_unit ?? result.unit) : result.unit;

  return (
    <Link href={`/dashboard/documents/${result.document_id}`}>
      <div
        className={cn(
          "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors hover:bg-muted/50",
          result.is_abnormal && "border-destructive/50 bg-destructive/5"
        )}
      >
        <div className="flex-1 min-w-0">
          {!compact && (
            <p className="text-sm font-medium truncate">{result.test_name}</p>
          )}
          <div className="flex items-center gap-2 mt-0.5">
            <span
              className={cn(
                "text-lg font-semibold",
                result.is_abnormal ? "text-destructive" : "text-foreground"
              )}
            >
              {Number(displayValue).toFixed(2)}
            </span>
            <span className="text-sm text-muted-foreground">{displayUnit}</span>
            {result.is_abnormal && (
              <Badge variant="destructive" className="text-[10px] h-5">
                {result.is_critical ? criticalText : abnormalText}
              </Badge>
            )}
          </div>
          {(result.reference_min || result.reference_max) && (
            <p className="text-xs text-muted-foreground mt-1">
              {refText}: {result.reference_min ?? "—"} - {result.reference_max ?? "—"} {displayUnit}
            </p>
          )}
        </div>
        <div className="text-end shrink-0">
          <div className="flex items-center justify-end gap-1.5 mb-0.5">
            {result.extraction_confidence != null && (
              <ConfidenceBadge confidence={Number(result.extraction_confidence)} />
            )}
            {result.needs_review && (
              <Badge variant="outline" className="text-[10px] h-5 border-amber-500/50 text-amber-600">
                <IconAlertTriangle className="h-3 w-3 me-0.5" />
              </Badge>
            )}
            {result.verified_by_user && (
              <Badge variant="outline" className="text-[10px] h-5 border-green-500/50 text-green-600">
                ✓
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{formatDate(result.test_date, locale, noDateText)}</p>
          {result.document && (
            <p className="text-xs text-muted-foreground truncate max-w-[100px]">
              {result.document.hospital_name || result.document.title}
            </p>
          )}
        </div>
        <IconChevronRight className="h-4 w-4 text-muted-foreground shrink-0 rtl:rotate-180" />
      </div>
    </Link>
  );
}

// Empty State Component
function EmptyState({ message, description, icon }: { message: string; description: string; icon?: React.ReactNode }) {
  return (
    <div className="text-center py-8 text-muted-foreground">
      {icon || <IconActivity className="h-10 w-10 mx-auto mb-3 opacity-50" />}
      <p className="text-sm font-medium">{message}</p>
      <p className="text-xs mt-1">{description}</p>
    </div>
  );
}
