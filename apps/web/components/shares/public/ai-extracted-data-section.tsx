"use client";

import * as React from "react";
import {
  IconSparkles,
  IconInfoCircle,
  IconFlask,
  IconPill,
  IconHeartbeat,
  IconStethoscope,
  IconCheck,
} from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { TrendExplorer } from "@/app/dashboard/health-data/_components/trend-explorer";
import type { ExtractedData } from "./medical-report";

// English-only translation stub for the Trend Explorer (which takes a
// `t` function). The public share page has no i18n provider — values
// mirror `apps/web/messages/en.json` under `healthData.*`. Update both
// when you extend the explorer's text.
const TREND_STRINGS: Record<string, string> = {
  "healthData.abnormal": "Abnormal",
  "healthData.entities.unit": "Unit",
  "healthData.noLabResults": "No lab results found",
  "healthData.results": "results",
  "healthData.trends.combined": "Combined",
  "healthData.trends.combinedDesc": "One range combining all documents",
  "healthData.trends.count": "Count",
  "healthData.trends.dragToSelect": "Drag to select date range",
  "healthData.trends.explorer": "Trend Explorer",
  "healthData.trends.explorerDesc": "Click a test to view its trend over time",
  "healthData.trends.labs": "Lab Tests",
  "healthData.trends.lastValue": "Last 3 results",
  "healthData.trends.noData": "No data in this range — try a wider date range",
  "healthData.trends.noValues": "No values for this test",
  "healthData.trends.normal": "Normal",
  "healthData.trends.perDocument": "Per document",
  "healthData.trends.perDocumentDesc": "Each point shows its own document's reference range",
  "healthData.trends.refRange": "Ref range",
  "healthData.trends.test": "Test",
  "healthData.trends.vital": "Vital",
  "healthData.trends.vitals": "Vital Signs",
  "healthData.vitals.noVitals": "No vital signs found",
  // Dot popover (the tooltip shown when hovering a chart point)
  "healthData.dotPopover.document": "Document",
  "healthData.dotPopover.original": "Original",
  "healthData.dotPopover.date": "Date",
  "healthData.dotPopover.raw": "Raw",
  "healthData.dotPopover.normalized": "Normalized",
  "healthData.dotPopover.value": "Value",
  "healthData.dotPopover.unit": "Unit",
  "healthData.dotPopover.ref": "Ref",
  "healthData.dotPopover.status": "Status",
};
const trendT = (key: string) => TREND_STRINGS[key] ?? key;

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

interface AiExtractedDataSectionProps {
  data: ExtractedData;
  /**
   * Mirrors the dashboard "click row to jump to source doc" behaviour:
   * the row passes its document id + entity id (lab/vital/dx/med id),
   * the parent scrolls Documents into view + selects the doc + draws
   * the bbox overlay.
   */
  onLocateOnDocument?: (documentId: string | null, entityId: string) => void;
}

export function AiExtractedDataSection({
  data,
  onLocateOnDocument,
}: AiExtractedDataSectionProps) {
  const [accepted, setAccepted] = React.useState(false);
  const canLocate = Boolean(onLocateOnDocument);
  const rowClass = canLocate
    ? "cursor-pointer hover:bg-muted/50 focus-visible:outline-none focus-visible:bg-muted/60"
    : "";
  const handleRowClick = (documentId: string | null, entityId: string) => {
    if (!onLocateOnDocument || !documentId) return;
    onLocateOnDocument(documentId, entityId);
  };
  const total = data.labResults.length + data.vitalSigns.length + data.diagnoses.length + data.medications.length;
  const abnormalCount = data.labResults.filter((l) => l.isAbnormal).length;

  const defaultTab = data.labResults.length > 0 ? "labs" : data.medications.length > 0 ? "medications" : data.vitalSigns.length > 0 ? "vitals" : "diagnoses";

  return (
    <section className="rounded-lg border bg-card">
      <div className="p-6">
        <div className="flex items-center gap-2 mb-1">
          <IconSparkles className="w-5 h-5 text-muted-foreground" />
          <h2 className="text-lg font-semibold">AI Extracted Data</h2>
          <Badge variant="secondary" className="text-[10px]">{total}</Badge>
          {abnormalCount > 0 && (
            <Badge variant="outline" className="text-[10px] border-red-500/50 text-red-600">
              {abnormalCount} abnormal
            </Badge>
          )}
        </div>

        {/* Disclaimer — must accept to reveal data */}
        <div className="flex items-start gap-3 p-3 rounded-lg bg-amber-500/5 border border-amber-500/20 mb-4 mt-3">
          <IconInfoCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-xs text-muted-foreground">
              AI-extracted data may contain errors. Always verify against the original document.
            </p>
            {!accepted && (
              <Button
                size="sm"
                variant="outline"
                className="mt-2 h-7 text-xs gap-1.5"
                onClick={() => setAccepted(true)}
              >
                <IconCheck className="h-3.5 w-3.5" />
                I understand, show data
              </Button>
            )}
          </div>
        </div>

        <div className="relative">
          {/* Blur overlay until accepted. z-20 (not z-10) so it covers
              the sticky `<TableHeader z-10>` rows — at the same z-level
              the sticky header was painting on top of the blur because
              its `position: sticky` creates its own stacking context
              and DOM order resolves the tie in its favor. */}
          {!accepted && (
            <div className="absolute inset-0 z-20 backdrop-blur-md bg-card/30 rounded-lg pointer-events-none" />
          )}

        <Tabs defaultValue={defaultTab}>
          <div className="overflow-x-auto pb-2">
            <TabsList className="w-max">
              {data.labResults.length > 0 && (
                <TabsTrigger value="labs" className="text-xs gap-1">
                  <IconFlask className="h-3.5 w-3.5" />
                  Lab Results
                  <Badge variant="secondary" className="text-[9px] px-1 h-4">{data.labResults.length}</Badge>
                </TabsTrigger>
              )}
              {data.medications.length > 0 && (
                <TabsTrigger value="medications" className="text-xs gap-1">
                  <IconPill className="h-3.5 w-3.5" />
                  Medications
                  <Badge variant="secondary" className="text-[9px] px-1 h-4">{data.medications.length}</Badge>
                </TabsTrigger>
              )}
              {data.vitalSigns.length > 0 && (
                <TabsTrigger value="vitals" className="text-xs gap-1">
                  <IconHeartbeat className="h-3.5 w-3.5" />
                  Vital Signs
                  <Badge variant="secondary" className="text-[9px] px-1 h-4">{data.vitalSigns.length}</Badge>
                </TabsTrigger>
              )}
              {data.diagnoses.length > 0 && (
                <TabsTrigger value="diagnoses" className="text-xs gap-1">
                  <IconStethoscope className="h-3.5 w-3.5" />
                  Diagnoses
                  <Badge variant="secondary" className="text-[9px] px-1 h-4">{data.diagnoses.length}</Badge>
                </TabsTrigger>
              )}
            </TabsList>
          </div>

          {/* Lab Results */}
          {data.labResults.length > 0 && (
            <TabsContent value="labs" className="mt-0">
              <div className="overflow-auto max-h-[500px] rounded-md border [&_[data-slot=table-container]]:overflow-visible">
                <Table>
                  <TableHeader className="sticky top-0 z-10">
                    <TableRow className="bg-card">
                      <TableHead className="text-[11px] w-24 bg-card">Document</TableHead>
                      <TableHead className="text-[11px] w-20 bg-card">Date</TableHead>
                      <TableHead className="text-[11px] w-[140px] bg-card">Test Name</TableHead>
                      <TableHead className="text-[11px] w-16 text-center bg-card">Value</TableHead>
                      <TableHead className="text-[11px] w-14 text-center bg-card">Unit</TableHead>
                      <TableHead className="text-[11px] w-14 text-center bg-card">Ref Min</TableHead>
                      <TableHead className="text-[11px] w-14 text-center bg-card">Ref Max</TableHead>
                      <TableHead className="text-[11px] w-16 bg-card">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.labResults.map((lab) => (
                      <TableRow
                        key={lab.id}
                        className={rowClass}
                        onClick={() => handleRowClick(lab.documentId, lab.id)}
                      >
                        <TableCell className="text-xs text-muted-foreground max-w-24 truncate" title={lab.documentTitle ?? undefined}>{lab.documentTitle ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{lab.date ?? "—"}</TableCell>
                        <TableCell className="text-xs font-medium max-w-[140px] truncate" title={lab.testName}>{lab.testName}</TableCell>
                        <TableCell className="text-xs font-mono text-center">{lab.value ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground text-center">{lab.unit ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground font-mono text-center">{lab.refMin ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground font-mono text-center">{lab.refMax ?? "—"}</TableCell>
                        <TableCell className="text-xs">
                          {lab.isAbnormal ? (
                            <span className="text-xs font-medium text-red-600 dark:text-red-400">Abnormal</span>
                          ) : lab.refMin != null || lab.refMax != null ? (
                            <span className="text-xs font-medium text-green-600 dark:text-green-400">Normal</span>
                          ) : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          )}

          {/* Medications */}
          {data.medications.length > 0 && (
            <TabsContent value="medications" className="mt-0">
              <div className="overflow-auto max-h-[500px] rounded-md border [&_[data-slot=table-container]]:overflow-visible">
                <Table>
                  <TableHeader className="sticky top-0 z-10">
                    <TableRow className="bg-card">
                      <TableHead className="text-[11px] w-24 bg-card">Document</TableHead>
                      <TableHead className="text-[11px] w-20 bg-card">Date</TableHead>
                      <TableHead className="text-[11px] w-[180px] bg-card">Medication</TableHead>
                      <TableHead className="text-[11px] w-20 bg-card">Dosage</TableHead>
                      <TableHead className="text-[11px] w-20 bg-card">Frequency</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.medications.map((med) => (
                      <TableRow
                        key={med.id}
                        className={rowClass}
                        onClick={() => handleRowClick(med.documentId, med.id)}
                      >
                        <TableCell className="text-xs text-muted-foreground max-w-24 truncate" title={med.documentTitle ?? undefined}>{med.documentTitle ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{med.date ?? "—"}</TableCell>
                        <TableCell className="text-xs font-medium">{med.name}</TableCell>
                        <TableCell className="text-xs font-mono">{med.dosageAmount && med.dosageUnit ? `${med.dosageAmount} ${med.dosageUnit}` : "—"}</TableCell>
                        <TableCell className="text-xs">{formatFrequency(med.frequencyUnit, med.frequencyCount)  || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          )}

          {/* Vital Signs */}
          {data.vitalSigns.length > 0 && (
            <TabsContent value="vitals" className="mt-0">
              <div className="overflow-auto max-h-[500px] rounded-md border [&_[data-slot=table-container]]:overflow-visible">
                <Table>
                  <TableHeader className="sticky top-0 z-10">
                    <TableRow className="bg-card">
                      <TableHead className="text-[11px] w-24 bg-card">Document</TableHead>
                      <TableHead className="text-[11px] w-20 bg-card">Date</TableHead>
                      <TableHead className="text-[11px] w-[140px] bg-card">Type</TableHead>
                      <TableHead className="text-[11px] w-20 text-center bg-card">Value</TableHead>
                      <TableHead className="text-[11px] w-16 text-center bg-card">Unit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.vitalSigns.map((vs) => (
                      <TableRow
                        key={vs.id}
                        className={rowClass}
                        onClick={() => handleRowClick(vs.documentId, vs.id)}
                      >
                        <TableCell className="text-xs text-muted-foreground max-w-24 truncate" title={vs.documentTitle ?? undefined}>{vs.documentTitle ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{vs.date ?? "—"}</TableCell>
                        <TableCell className="text-xs font-medium capitalize">{vs.vitalType.replace(/_/g, " ")}</TableCell>
                        <TableCell className="text-xs font-mono text-center">{vs.valueSecondary ? `${vs.valuePrimary}/${vs.valueSecondary}` : String(vs.valuePrimary ?? "—")}</TableCell>
                        <TableCell className="text-xs text-muted-foreground text-center">{vs.unit ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          )}

          {/* Diagnoses */}
          {data.diagnoses.length > 0 && (
            <TabsContent value="diagnoses" className="mt-0">
              <div className="overflow-auto max-h-[500px] rounded-md border [&_[data-slot=table-container]]:overflow-visible">
                <Table>
                  <TableHeader className="sticky top-0 z-10">
                    <TableRow className="bg-card">
                      <TableHead className="text-[11px] w-24 bg-card">Document</TableHead>
                      <TableHead className="text-[11px] w-20 bg-card">Date</TableHead>
                      <TableHead className="text-[11px] w-[200px] bg-card">Diagnosis</TableHead>
                      <TableHead className="text-[11px] w-20 bg-card">Code</TableHead>
                      <TableHead className="text-[11px] w-16 bg-card">System</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.diagnoses.map((dx) => (
                      <TableRow
                        key={dx.id}
                        className={rowClass}
                        onClick={() => handleRowClick(dx.documentId, dx.id)}
                      >
                        <TableCell className="text-xs text-muted-foreground max-w-24 truncate" title={dx.documentTitle ?? undefined}>{dx.documentTitle ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{dx.date ?? "—"}</TableCell>
                        <TableCell className="text-xs font-medium">{dx.name}</TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">{dx.code ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{dx.codeSystem ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          )}
        </Tabs>

        {/* Trend Explorer — sits inside the same `relative` container as
            the Tabs, so the same blur overlay above (`z-20`) covers both
            until the user clicks "I understand, show data". Hidden when
            the share has no rich trend data (older shares without the
            labResultsTrend / vitalSignsTrend arrays).

            `onDotClick` overrides the dashboard's default
            "open /dashboard/documents in a new tab" behaviour with the
            share page's `onLocateOnDocument` — scrolls to the doc
            inline within this same shared report instead. */}
        {((data.labResultsTrend?.length ?? 0) > 0 ||
          (data.vitalSignsTrend?.length ?? 0) > 0) && (
          <div className="mt-6">
            <TrendExplorer
              labs={data.labResultsTrend ?? []}
              vitals={data.vitalSignsTrend ?? []}
              t={trendT}
              onDotClick={onLocateOnDocument
                ? (docId, labId) => onLocateOnDocument(docId, labId)
                : undefined}
            />
          </div>
        )}
        </div>
      </div>
    </section>
  );
}
