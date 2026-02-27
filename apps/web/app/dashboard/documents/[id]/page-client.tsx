"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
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
  isPdf: boolean;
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

function LabResultsTable({ labResults, t }: { labResults: LabResultWithStatus[]; t: (key: string) => string }) {
  const { setHoveredEntityId } = useBboxHighlight();

  if (labResults.length === 0) {
    return <EmptyState t={t} />;
  }

  return (
    <div className="rounded-lg border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-xs">{t("documentDetail.ai.biomarker")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.value")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.unit")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.referenceRange")}</TableHead>
            <TableHead className="text-xs text-end">{t("documentDetail.ai.statusLabel")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {labResults.map((result) => (
            <TableRow
              key={result.id}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredEntityId(result.id)}
              onMouseLeave={() => setHoveredEntityId(null)}
            >
              <TableCell className="text-sm font-medium">
                {result.test_name}
              </TableCell>
              <TableCell className="text-sm font-mono">
                {result.value}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {result.unit || "—"}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {result.reference_min !== null && result.reference_max !== null
                  ? `${result.reference_min} – ${result.reference_max}`
                  : "—"}
              </TableCell>
              <TableCell className="text-end">
                <StatusBadge status={result.status} t={t} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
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
            <TableHead className="text-xs">{t("documentDetail.ai.dosage")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.frequency")}</TableHead>
            <TableHead className="text-xs text-end">{t("documentDetail.ai.code")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {medications.map((med) => (
            <TableRow
              key={med.id}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredEntityId(med.id)}
              onMouseLeave={() => setHoveredEntityId(null)}
            >
              <TableCell className="text-sm font-medium">{med.name}</TableCell>
              <TableCell className="text-sm">
                {med.dosage_amount && med.dosage_unit
                  ? `${med.dosage_amount} ${med.dosage_unit}`
                  : "—"}
              </TableCell>
              <TableCell className="text-sm">
                {med.frequency_count && med.frequency_unit
                  ? `${med.frequency_count}× ${med.frequency_unit}`
                  : "—"}
              </TableCell>
              <TableCell className="text-sm text-end text-muted-foreground font-mono">
                {med.medication_code || "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// ─── Vital Signs Table ──────────────────────────────────────────────────────

function VitalSignsTable({ vitalSigns, t, locale }: { vitalSigns: VitalSign[]; t: (key: string) => string; locale: string }) {
  const { setHoveredEntityId } = useBboxHighlight();

  if (vitalSigns.length === 0) {
    return <EmptyState t={t} />;
  }

  return (
    <div className="rounded-lg border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-xs">{t("documentDetail.ai.type")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.value")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.unit")}</TableHead>
            <TableHead className="text-xs text-end">{t("documentDetail.ai.date")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {vitalSigns.map((vs) => (
            <TableRow
              key={vs.id}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredEntityId(vs.id)}
              onMouseLeave={() => setHoveredEntityId(null)}
            >
              <TableCell className="text-sm font-medium">{vs.vital_type}</TableCell>
              <TableCell className="text-sm font-mono">
                {vs.value_secondary
                  ? `${vs.value_primary} / ${vs.value_secondary}`
                  : String(vs.value_primary ?? "—")}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">{vs.unit || "—"}</TableCell>
              <TableCell className="text-sm text-end text-muted-foreground">
                {vs.measurement_date ? formatDate(vs.measurement_date, locale) : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// ─── Diagnoses Table ────────────────────────────────────────────────────────

function DiagnosesTable({ diagnoses, t, locale }: { diagnoses: Diagnosis[]; t: (key: string) => string; locale: string }) {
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
            <TableHead className="text-xs">{t("documentDetail.ai.code")}</TableHead>
            <TableHead className="text-xs">{t("documentDetail.ai.codeSystem")}</TableHead>
            <TableHead className="text-xs text-end">{t("documentDetail.ai.date")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {diagnoses.map((diag) => (
            <TableRow
              key={diag.id}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredEntityId(diag.id)}
              onMouseLeave={() => setHoveredEntityId(null)}
            >
              <TableCell className="text-sm font-medium">{diag.name}</TableCell>
              <TableCell className="text-sm font-mono text-muted-foreground">
                {diag.diagnosis_code || "—"}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {diag.code_system || "—"}
              </TableCell>
              <TableCell className="text-sm text-end text-muted-foreground">
                {diag.diagnosis_date ? formatDate(diag.diagnosis_date, locale) : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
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
  isPdf,
}: DocumentAiPanelProps) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const [isRetrying, setIsRetrying] = React.useState(false);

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
              </TabsList>

              <TabsContent value="lab" className="mt-3">
                <LabResultsTable labResults={labResults} t={t} />
              </TabsContent>
              <TabsContent value="medications" className="mt-3">
                <MedicationsTable medications={medications} t={t} />
              </TabsContent>
              <TabsContent value="vitals" className="mt-3">
                <VitalSignsTable vitalSigns={vitalSigns} t={t} locale={locale} />
              </TabsContent>
              <TabsContent value="diagnoses" className="mt-3">
                <DiagnosesTable diagnoses={diagnoses} t={t} locale={locale} />
              </TabsContent>
            </Tabs>

            {/* PDF bbox note */}
            {isPdf && (labResults.length > 0 || medications.length > 0 || vitalSigns.length > 0 || diagnoses.length > 0) && (
              <p className="text-xs text-muted-foreground text-center">
                {t("documentDetail.ai.bboxNotSupported")}
              </p>
            )}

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
