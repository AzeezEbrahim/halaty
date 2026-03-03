"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useBreadcrumb } from "@/components/breadcrumb-context";
import {
  IconFile,
  IconFileTypePdf,
  IconPhoto,
  IconPencil,
  IconSparkles,
  IconAlertTriangle,
  IconCheck,
  IconInfoCircle,
  IconLoader2,
  IconCircleCheck,
  IconCircleX,
  IconCircleDashed,
  IconPill,
  IconHeartbeat,
  IconStethoscope,
  IconFlask,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import {
  Alert,
  AlertDescription,
} from "@workspace/ui/components/alert";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@workspace/ui/components/tooltip";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";

import { createBrowserClient } from "@workspace/supabase/client";
import { DocumentEditDialog } from "@/components/documents/document-form";
import { retryDocumentProcessing } from "@/lib/actions/process-document";
import type { Database } from "@workspace/supabase/types";
import type {
  Document,
  LabResultWithStatus,
  Medication,
  VitalSign,
  Diagnosis,
  ProcessingJob,
} from "@/lib/queries/documents";

type ProcessingStatus = Database["public"]["Enums"]["processing_status"];
import { useBboxHighlight } from "./bbox-context";
import { useLocale } from "@/components/providers/locale-provider";

// ─── Shared Types ───────────────────────────────────────────────────────────

interface DocumentDetailClientProps {
  document: Document;
  isEditMode: boolean;
}

interface DocumentAiPanelProps {
  document: Document;
  labResults: LabResultWithStatus[];
  medications: Medication[];
  vitalSigns: VitalSign[];
  diagnoses: Diagnosis[];
  processingJob: ProcessingJob | null;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const formatIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  pdf: IconFileTypePdf,
  jpg: IconPhoto,
  png: IconPhoto,
  jpeg: IconPhoto,
  webp: IconPhoto,
  heic: IconPhoto,
  heif: IconPhoto,
};

function formatFileSize(bytes: number | null, unknownText: string = "Unknown"): string {
  if (!bytes) return unknownText;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTime(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// ─── Lab Results Table ──────────────────────────────────────────────────────

function formatRefRange(min: number | null, max: number | null): string {
  if (min !== null && max !== null) return `${min} – ${max}`;
  if (min !== null) return `> ${min}`;
  if (max !== null) return `< ${max}`;
  return "—";
}

function LabResultsTable({ labResults, t }: { labResults: LabResultWithStatus[]; t: (key: string) => string }) {
  const { hoveredEntityId, setHoveredEntityId } = useBboxHighlight();
  const [showNormalized, setShowNormalized] = React.useState(false);

  if (labResults.length === 0) {
    return <EmptyState t={t} />;
  }

  const hasNormalized = labResults.some((r) => r.normalized_value != null);

  return (
    <div className="space-y-2">
      {hasNormalized && (
        <div className="flex items-center justify-end px-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs gap-1.5"
            onClick={() => setShowNormalized((v) => !v)}
          >
            <IconSparkles className="h-3 w-3" />
            {showNormalized ? t("documentDetail.ai.showRaw") : t("documentDetail.ai.showNormalized")}
          </Button>
        </div>
      )}
      <div className="rounded-lg border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">{t("documentDetail.ai.biomarker")}</TableHead>
              <TableHead className="text-xs">{t("documentDetail.ai.value")}</TableHead>
              <TableHead className="text-xs">{t("documentDetail.ai.unit")}</TableHead>
              <TableHead className="text-xs">{t("documentDetail.ai.refMin")}</TableHead>
              <TableHead className="text-xs">{t("documentDetail.ai.refMax")}</TableHead>
              <TableHead className="text-xs">{t("documentDetail.ai.statusLabel")}</TableHead>
              <TableHead className="text-xs">{t("documentDetail.ai.aiNotes")}</TableHead>
              <TableHead className="text-xs text-end">{t("documentDetail.ai.flags")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {labResults.map((result) => {
              const flagged = !!result.ai_notes;
              const displayValue = showNormalized
                ? (result.normalized_value ?? result.value)
                : result.value;
              const displayUnit = showNormalized
                ? (result.normalized_value != null ? result.canonical_unit : result.unit)
                : result.unit;
              const displayRefMin = showNormalized
                ? result.reference_min
                : (result.original_reference_min ?? result.reference_min);
              const displayRefMax = showNormalized
                ? result.reference_max
                : (result.original_reference_max ?? result.reference_max);
              // Detect which fields were changed by normalization
              const nameChanged = showNormalized && result.canonical_name != null && result.canonical_name !== result.test_name;
              const valueChanged = showNormalized && result.normalized_value != null && result.normalized_value !== result.value;
              const unitChanged = showNormalized && result.canonical_unit != null && result.unit != null && result.canonical_unit.toLowerCase() !== result.unit.toLowerCase();
              const refMinChanged = showNormalized && result.original_reference_min != null && result.original_reference_min !== result.reference_min;
              const refMaxChanged = showNormalized && result.original_reference_max != null && result.original_reference_max !== result.reference_max;
              const yellowCell = "border border-dashed border-yellow-500/40 bg-yellow-500/5";

              return (
              <TableRow
                key={result.id}
                data-entity-id={result.id}
                className={cn(
                  "cursor-pointer",
                  flagged && "bg-amber-500/10",
                  hoveredEntityId === result.id && "bg-primary/10 ring-1 ring-primary/30",
                )}
                onMouseEnter={() => setHoveredEntityId(result.id)}
                onMouseLeave={() => setHoveredEntityId(null)}
              >
                <TableCell className={cn("text-sm font-medium max-w-[140px] truncate", nameChanged && yellowCell)}>
                  {nameChanged ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="truncate cursor-help">{result.canonical_name}</span>
                      </TooltipTrigger>
                      <TooltipContent>Raw: {result.test_name}</TooltipContent>
                    </Tooltip>
                  ) : (
                    <span className="truncate" title={showNormalized ? (result.canonical_name ?? result.test_name) : result.test_name}>
                      {showNormalized ? (result.canonical_name ?? result.test_name) : result.test_name}
                    </span>
                  )}
                </TableCell>
                <TableCell className={cn("text-sm font-mono", valueChanged && yellowCell)}>
                  {valueChanged ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help">{displayValue}</span>
                      </TooltipTrigger>
                      <TooltipContent>Raw: {result.value} {result.unit}</TooltipContent>
                    </Tooltip>
                  ) : displayValue}
                </TableCell>
                <TableCell className={cn("text-sm text-muted-foreground", unitChanged && yellowCell)}>
                  {unitChanged ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help">{displayUnit}</span>
                      </TooltipTrigger>
                      <TooltipContent>Raw: {result.unit}</TooltipContent>
                    </Tooltip>
                  ) : (displayUnit || "—")}
                </TableCell>
                <TableCell className={cn("text-sm font-mono text-muted-foreground", refMinChanged && yellowCell)}>
                  {refMinChanged ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help">{displayRefMin != null ? String(displayRefMin) : "—"}</span>
                      </TooltipTrigger>
                      <TooltipContent>Raw: {result.original_reference_min != null ? String(result.original_reference_min) : "—"}</TooltipContent>
                    </Tooltip>
                  ) : (displayRefMin !== null && displayRefMin !== undefined ? String(displayRefMin) : "—")}
                </TableCell>
                <TableCell className={cn("text-sm font-mono text-muted-foreground", refMaxChanged && yellowCell)}>
                  {refMaxChanged ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help">{displayRefMax != null ? String(displayRefMax) : "—"}</span>
                      </TooltipTrigger>
                      <TooltipContent>Raw: {result.original_reference_max != null ? String(result.original_reference_max) : "—"}</TooltipContent>
                    </Tooltip>
                  ) : (displayRefMax !== null && displayRefMax !== undefined ? String(displayRefMax) : "—")}
                </TableCell>
                <TableCell>
                  <StatusBadge status={result.status} t={t} />
                </TableCell>
                <TableCell className="text-sm text-muted-foreground max-w-[150px] truncate" title={result.ai_notes ?? undefined}>
                  {result.ai_notes ? (
                    <span className="flex items-center gap-1">
                      <IconAlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                      <span className="truncate">{result.ai_notes}</span>
                    </span>
                  ) : "—"}
                </TableCell>
                <TableCell className="text-end">
                  {result.needs_review && (
                    <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-600">
                      {t("documentDetail.ai.review")}
                    </Badge>
                  )}
                </TableCell>
              </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

// ─── Medications Table ──────────────────────────────────────────────────────

function MedicationsTable({ medications, t }: { medications: Medication[]; t: (key: string) => string }) {
  const { setHoveredEntityId } = useBboxHighlight();

  if (medications.length === 0) {
    return <EmptyState t={t} />;
  }

  return (
    <div className="rounded-lg border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-xs">{t("documentDetail.ai.medication")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.dosageValue")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.unit")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.frequency")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.aiNotes")}</TableHead>
            <TableHead className="text-xs text-end">{t("documentDetail.ai.flags")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {medications.map((med) => {
            const flagged = !!med.ai_notes;
            return (
            <TableRow
              key={med.id}
              data-entity-id={med.id}
              className={cn("cursor-pointer", flagged && "bg-amber-500/10")}
              onMouseEnter={() => setHoveredEntityId(med.id)}
              onMouseLeave={() => setHoveredEntityId(null)}
            >
              <TableCell className="text-sm font-medium">{med.name}</TableCell>
              <TableCell className="text-sm font-mono">
                {med.dosage_amount ?? "—"}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {med.dosage_unit ?? "—"}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {med.frequency_count && med.frequency_unit
                  ? `${med.frequency_count}×/${med.frequency_unit}`
                  : "—"}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground max-w-[150px] truncate" title={med.ai_notes ?? undefined}>
                {med.ai_notes ? (
                  <span className="flex items-center gap-1">
                    <IconAlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                    <span className="truncate">{med.ai_notes}</span>
                  </span>
                ) : "—"}
              </TableCell>
              <TableCell className="text-end" />
            </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

// ─── Vital Signs Table ──────────────────────────────────────────────────────

function VitalSignsTable({ vitalSigns, t }: { vitalSigns: VitalSign[]; t: (key: string) => string }) {
  const { setHoveredEntityId } = useBboxHighlight();

  if (vitalSigns.length === 0) {
    return <EmptyState t={t} />;
  }

  return (
    <div className="rounded-lg border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-xs">{t("documentDetail.ai.vitalName")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.value")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.unit")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.aiNotes")}</TableHead>
            <TableHead className="text-xs text-end">{t("documentDetail.ai.flags")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {vitalSigns.map((vs) => {
            const flagged = !!vs.ai_notes;
            return (
            <TableRow
              key={vs.id}
              data-entity-id={vs.id}
              className={cn("cursor-pointer", flagged && "bg-amber-500/10")}
              onMouseEnter={() => setHoveredEntityId(vs.id)}
              onMouseLeave={() => setHoveredEntityId(null)}
            >
              <TableCell className="text-sm font-medium">{vs.vital_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</TableCell>
              <TableCell className="text-sm font-mono">
                {String(vs.value_primary ?? "—")}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">{vs.unit || "—"}</TableCell>
              <TableCell className="text-sm text-muted-foreground max-w-[150px] truncate" title={vs.ai_notes ?? undefined}>
                {vs.ai_notes ? (
                  <span className="flex items-center gap-1">
                    <IconAlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                    <span className="truncate">{vs.ai_notes}</span>
                  </span>
                ) : "—"}
              </TableCell>
              <TableCell className="text-end" />
            </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

// ─── Diagnoses Table ────────────────────────────────────────────────────────

function DiagnosesTable({ diagnoses, t }: { diagnoses: Diagnosis[]; t: (key: string) => string }) {
  const { setHoveredEntityId } = useBboxHighlight();

  if (diagnoses.length === 0) {
    return <EmptyState t={t} />;
  }

  return (
    <div className="rounded-lg border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-xs">{t("documentDetail.ai.diagnosis")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.aiNotes")}</TableHead>
            <TableHead className="text-xs text-end">{t("documentDetail.ai.flags")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {diagnoses.map((diag) => {
            const flagged = !!diag.ai_notes;
            return (
            <TableRow
              key={diag.id}
              data-entity-id={diag.id}
              className={cn("cursor-pointer", flagged && "bg-amber-500/10")}
              onMouseEnter={() => setHoveredEntityId(diag.id)}
              onMouseLeave={() => setHoveredEntityId(null)}
            >
              <TableCell className="text-sm font-medium">{diag.name}</TableCell>
              <TableCell className="text-sm text-muted-foreground max-w-[150px] truncate" title={diag.ai_notes ?? undefined}>
                {diag.ai_notes ? (
                  <span className="flex items-center gap-1">
                    <IconAlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                    <span className="truncate">{diag.ai_notes}</span>
                  </span>
                ) : "—"}
              </TableCell>
              <TableCell className="text-end">
                {diag.needs_review && (
                  <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-600">
                    {t("documentDetail.ai.review")}
                  </Badge>
                )}
              </TableCell>
            </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

// ─── Metadata Info Card ──────────────────────────────────────────────────────

function MetadataInfoCard({ document, t, locale }: { document: Document; t: (key: string) => string; locale: string }) {
  const aiMetadata = document.ai_metadata as Record<string, unknown> | null;
  const dateFound = aiMetadata?.date_found as boolean | undefined;
  const metaAiNotes = aiMetadata?.ai_notes as string | null | undefined;

  return (
    <div className="rounded-lg border divide-y divide-border">
      <div className="flex items-center justify-between px-4 py-2.5">
        <span className="text-sm text-muted-foreground">{t("documentDetail.ai.physician")}</span>
        <span className="text-sm">{document.doctor_name || "—"}</span>
      </div>
      <div className="flex items-center justify-between px-4 py-2.5">
        <span className="text-sm text-muted-foreground">{t("documentDetail.ai.date")}</span>
        <span className="text-sm">{document.document_date ? formatDate(document.document_date, locale) : "—"}</span>
      </div>
      <div className="flex items-center justify-between px-4 py-2.5">
        <span className="text-sm text-muted-foreground">{t("documentDetail.ai.dateFound")}</span>
        <span className="text-sm">
          {dateFound !== undefined ? (
            <Badge variant={dateFound ? "default" : "outline"} className={`text-xs ${dateFound ? "bg-green-600" : ""}`}>
              {dateFound ? t("documentDetail.ai.dateFoundYes") : t("documentDetail.ai.dateFoundNo")}
            </Badge>
          ) : "—"}
        </span>
      </div>
      {metaAiNotes && (
        <div className="px-4 py-2.5">
          <span className="text-sm text-muted-foreground block mb-1">{t("documentDetail.ai.aiNotes")}</span>
          <p className="text-sm flex items-start gap-1.5">
            <IconAlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
            <span>{metaAiNotes}</span>
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Small Shared Components ────────────────────────────────────────────────

function EmptyState({ t }: { t: (key: string) => string }) {
  return (
    <div className="text-center py-6 text-muted-foreground">
      <p className="text-sm">{t("documentDetail.ai.noData")}</p>
    </div>
  );
}

function StatusBadge({ status, t }: { status: string; t: (key: string) => string }) {
  if (status === "normal") {
    return (
      <Badge variant="secondary">
        <IconCheck className="h-3 w-3" />
        {t("documentDetail.ai.normal")}
      </Badge>
    );
  }
  if (status === "abnormal") {
    return (
      <Badge variant="destructive">
        <IconAlertTriangle className="h-3 w-3" />
        {t("documentDetail.ai.abnormal")}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-muted-foreground">
      {t("documentDetail.unknown")}
    </Badge>
  );
}

// ─── Processing Status Config ───────────────────────────────────────────────

interface ProcessingStatusConfig {
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  variant: "default" | "secondary" | "destructive" | "outline";
  className: string;
  iconClassName?: string;
}

function getProcessingStatusConfig(status: string, t: (key: string) => string): ProcessingStatusConfig {
  switch (status) {
    case "completed":
      return {
        label: t("documentDetail.ai.status.processed"),
        description: t("documentDetail.ai.status.processedDesc"),
        icon: IconCircleCheck,
        variant: "default",
        className: "bg-green-600",
      };
    case "processing":
      return {
        label: t("documentDetail.ai.status.processing"),
        description: t("documentDetail.ai.status.processingDesc"),
        icon: IconLoader2,
        variant: "secondary",
        className: "",
        iconClassName: "animate-spin",
      };
    case "failed":
      return {
        label: t("documentDetail.ai.status.failed"),
        description: t("documentDetail.ai.status.failedDesc"),
        icon: IconCircleX,
        variant: "destructive",
        className: "",
      };
    default:
      return {
        label: t("documentDetail.ai.status.pending"),
        description: t("documentDetail.ai.status.pendingDesc"),
        icon: IconCircleDashed,
        variant: "outline",
        className: "",
      };
  }
}

// ─── DocumentDetailClient (metadata card) ───────────────────────────────────

export function DocumentDetailClient({
  document,
  isEditMode: initialEditMode,
}: DocumentDetailClientProps) {
  const { t, locale } = useLocale();
  const { setDynamicLabel, clearDynamicLabel } = useBreadcrumb();
  const [isEditDialogOpen, setIsEditDialogOpen] = React.useState(initialEditMode);

  React.useEffect(() => {
    if (initialEditMode) {
      setIsEditDialogOpen(true);
    }
  }, [initialEditMode]);

  React.useEffect(() => {
    const extension = document.file_format ? `.${document.file_format}` : '';
    const label = `${document.title}${extension}`;
    setDynamicLabel(document.id, label);
    return () => clearDynamicLabel(document.id);
  }, [document.id, document.title, document.file_format, setDynamicLabel, clearDynamicLabel]);

  const FormatIcon = formatIcons[document.file_format] ?? IconFile;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">{t("documentDetail.details")}</CardTitle>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsEditDialogOpen(true)}
            >
              <IconPencil className="me-2 h-4 w-4" />
              {t("common.edit")}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-border">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground shrink-0">{t("documentDetail.file")}</span>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <FormatIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                <span className="font-medium truncate">{document.file_name}</span>
                <Badge variant="secondary" className="text-[10px] font-normal shrink-0">
                  {document.file_format.toUpperCase()}
                </Badge>
              </div>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">{t("documentDetail.size")}</span>
              <span className="text-sm">{formatFileSize(document.file_size_bytes, t("documentDetail.unknown"))}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">{t("documentDetail.documentDate")}</span>
              <span className="text-sm">
                {document.document_date ? formatDate(document.document_date, locale) : (
                  <span className="text-muted-foreground/60">—</span>
                )}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">{t("documentDetail.facility")}</span>
              <span className="text-sm">
                {document.hospital_name || <span className="text-muted-foreground/60">—</span>}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">{t("documentDetail.doctor")}</span>
              <span className="text-sm">
                {document.doctor_name || <span className="text-muted-foreground/60">—</span>}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">{t("documentDetail.tags")}</span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {document.tags && document.tags.length > 0 ? (
                  document.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="text-xs font-normal">
                      {tag}
                    </Badge>
                  ))
                ) : (
                  <span className="text-sm text-muted-foreground/60">—</span>
                )}
              </div>
            </div>
            {document.notes && (
              <div className="px-4 py-3">
                <span className="text-sm text-muted-foreground block mb-1.5">{t("documentDetail.notes")}</span>
                <p className="text-sm whitespace-pre-wrap leading-relaxed">{document.notes}</p>
              </div>
            )}
            <div className="flex items-center justify-between px-4 py-3 bg-muted/30">
              <span className="text-sm text-muted-foreground">{t("documentDetail.uploaded")}</span>
              <span className="text-sm text-muted-foreground">{formatDateTime(document.created_at, locale)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <DocumentEditDialog
        document={document}
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
      />
    </div>
  );
}

// ─── DocumentAiPanel (new side panel) ───────────────────────────────────────

export function DocumentAiPanel({
  document,
  labResults: initialLabResults,
  medications: initialMedications,
  vitalSigns: initialVitalSigns,
  diagnoses: initialDiagnoses,
  processingJob: initialJob,
}: DocumentAiPanelProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useLocale();
  const { setHoveredEntityId } = useBboxHighlight();
  const [isRetrying, setIsRetrying] = React.useState(false);

  // Auto-highlight entity from ?highlight= query param (e.g. from sandbox chart link)
  React.useEffect(() => {
    const highlightId = searchParams.get("highlight");
    if (!highlightId) return;
    setHoveredEntityId(highlightId);
    // Scroll the highlighted row into view
    requestAnimationFrame(() => {
      const row = window.document.querySelector(`[data-entity-id="${highlightId}"]`);
      row?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, [searchParams, setHoveredEntityId]);

  // Realtime state — prefer job status (more recent) over document status
  const [currentStatus, setCurrentStatus] = React.useState<ProcessingStatus>(
    (initialJob?.status as ProcessingStatus) ?? document.processing_status
  );
  const [progressPercent, setProgressPercent] = React.useState(initialJob?.progress_percent ?? 0);
  const [currentLayer, setCurrentLayer] = React.useState<string | undefined>(
    (initialJob?.result as Record<string, unknown>)?.current_layer as string | undefined
  );

  // Use initial data — will refresh via router.refresh() when processing completes
  const labResults = initialLabResults;
  const medications = initialMedications;
  const vitalSigns = initialVitalSigns;
  const diagnoses = initialDiagnoses;

  const hasAiData = document.ai_summary || labResults.length > 0 || medications.length > 0 || vitalSigns.length > 0 || diagnoses.length > 0;
  const abnormalCount = labResults.filter(r => r.status === "abnormal").length;
  const needsReviewCount =
    labResults.filter(r => !!r.needs_review).length +
    diagnoses.filter(d => !!d.needs_review).length;
  const statusConfig = getProcessingStatusConfig(currentStatus, t);
  const StatusIcon = statusConfig.icon;

  // Determine default tab (first tab with data)
  const defaultTab = React.useMemo(() => {
    if (labResults.length > 0) return "lab";
    if (medications.length > 0) return "medications";
    if (vitalSigns.length > 0) return "vitals";
    if (diagnoses.length > 0) return "diagnoses";
    return "lab";
  }, [labResults.length, medications.length, vitalSigns.length, diagnoses.length]);

  // ─── Poll processing job status ─────────────────────────────────────────
  React.useEffect(() => {
    if (currentStatus !== "processing" && currentStatus !== "pending") return;

    const supabase = createBrowserClient();
    const interval = setInterval(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase as any)
        .from("processing_jobs")
        .select("*")
        .eq("document_id", document.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!data) return;

      const status = data.status as ProcessingStatus;
      const percent = (data.progress_percent as number) ?? 0;
      const result = data.result as Record<string, unknown> | null;
      const layer = result?.current_layer as string | undefined;

      setProgressPercent(percent);
      setCurrentLayer(layer);
      setCurrentStatus(status);

      if (status === "completed" || status === "failed") {
        router.refresh();
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [document.id, currentStatus, router]);

  const handleRetryProcessing = async () => {
    setIsRetrying(true);
    try {
      const result = await retryDocumentProcessing(document.id);
      if (result.success) {
        toast.success(t("documentDetail.ai.processingStarted"), {
          description: t("documentDetail.ai.processingStartedDesc"),
        });
        setCurrentStatus("processing");
        setProgressPercent(0);
        setCurrentLayer(undefined);
        router.refresh();
      } else {
        toast.error(t("documentDetail.ai.processingFailed"), {
          description: result.error,
        });
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <Card className="flex flex-col overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <IconSparkles className="h-4 w-4 text-primary shrink-0" />
            <CardTitle className="text-base truncate">{t("documentDetail.ai.title")}</CardTitle>
            {abnormalCount > 0 && (
              <Badge variant="destructive" className="text-xs shrink-0">
                {abnormalCount} {t("documentDetail.ai.abnormal")}
              </Badge>
            )}
            {needsReviewCount > 0 && (
              <Badge variant="outline" className="text-xs shrink-0 border-amber-500/50 text-amber-600">
                <IconAlertTriangle className="h-3 w-3 me-1" />
                {needsReviewCount} {t("documentDetail.ai.needsReview")}
              </Badge>
            )}
          </div>
          {currentStatus !== "processing" && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleRetryProcessing}
              disabled={isRetrying}
              className="shrink-0"
            >
              {isRetrying ? (
                <>
                  <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                  {t("documentDetail.ai.processingBtn")}
                </>
              ) : (
                <>
                  <IconSparkles className="me-2 h-4 w-4" />
                  {currentStatus === "completed"
                    ? t("documentDetail.ai.reanalyze")
                    : currentStatus === "failed"
                      ? t("documentDetail.ai.retry")
                      : t("documentDetail.ai.process")}
                </>
              )}
            </Button>
          )}
        </div>
        <CardDescription>{t("documentDetail.ai.description")}</CardDescription>
      </CardHeader>

      <CardContent className="flex-1 space-y-4 overflow-y-auto">
        {/* Processing Status Badge */}
        <div className="flex items-center gap-2 p-2.5 rounded-lg border">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted">
            <StatusIcon className={`h-4 w-4 ${statusConfig.iconClassName ?? ""}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <Badge variant={statusConfig.variant} className={`text-xs ${statusConfig.className}`}>
                {statusConfig.label}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {statusConfig.description}
            </p>
          </div>
        </div>

        {/* No Data State */}
        {!hasAiData && currentStatus !== "processing" && currentStatus !== "pending" ? (
          <div className="text-center py-8 text-muted-foreground">
            <IconSparkles className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">{t("documentDetail.ai.noInsights")}</p>
            <p className="text-xs mt-1">
              {currentStatus === "failed"
                ? t("documentDetail.ai.status.failedDesc")
                : t("documentDetail.ai.clickProcess")}
            </p>
          </div>
        ) : hasAiData ? (
          <>
            {/* AI Summary */}
            {document.ai_summary && (
              <div>
                <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
                  <IconSparkles className="h-4 w-4" />
                  {t("documentDetail.ai.summary")}
                </h4>
                <div className="p-3 rounded-lg bg-muted/50 text-sm">
                  <p className="whitespace-pre-wrap">{document.ai_summary}</p>
                </div>
              </div>
            )}

            {/* Entity Tabs */}
            <Tabs defaultValue={defaultTab} className="w-full">
              <TabsList className="w-full">
                <TabsTrigger value="lab" className="flex-1 gap-1.5 text-xs">
                  <IconFlask className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t("documentDetail.ai.labResults")}</span>
                  {labResults.length > 0 && (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                      {labResults.length}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="medications" className="flex-1 gap-1.5 text-xs">
                  <IconPill className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t("documentDetail.ai.medications")}</span>
                  {medications.length > 0 && (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                      {medications.length}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="vitals" className="flex-1 gap-1.5 text-xs">
                  <IconHeartbeat className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t("documentDetail.ai.vitalSigns")}</span>
                  {vitalSigns.length > 0 && (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                      {vitalSigns.length}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="diagnoses" className="flex-1 gap-1.5 text-xs">
                  <IconStethoscope className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t("documentDetail.ai.diagnoses")}</span>
                  {diagnoses.length > 0 && (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                      {diagnoses.length}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="info" className="flex-1 gap-1.5 text-xs">
                  <IconInfoCircle className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t("documentDetail.ai.info")}</span>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="lab" className="mt-3">
                <LabResultsTable labResults={labResults} t={t} />
              </TabsContent>
              <TabsContent value="medications" className="mt-3">
                <MedicationsTable medications={medications} t={t} />
              </TabsContent>
              <TabsContent value="vitals" className="mt-3">
                <VitalSignsTable vitalSigns={vitalSigns} t={t} />
              </TabsContent>
              <TabsContent value="diagnoses" className="mt-3">
                <DiagnosesTable diagnoses={diagnoses} t={t} />
              </TabsContent>
              <TabsContent value="info" className="mt-3">
                <MetadataInfoCard document={document} t={t} locale={locale} />
              </TabsContent>
            </Tabs>

            {/* Medical Disclaimer */}
            <Alert>
              <IconInfoCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                {t("documentDetail.ai.disclaimer")}
              </AlertDescription>
            </Alert>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
