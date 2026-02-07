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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible";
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
import { DocumentEditDialog } from "@/components/documents/document-form";
import { retryDocumentProcessing } from "@/lib/actions/process-document";
import type { Document, LabResultWithStatus } from "@/lib/queries/documents";
import { useLocale } from "@/components/providers/locale-provider";

interface DocumentDetailClientProps {
  document: Document;
  labResults: LabResultWithStatus[];
  isEditMode: boolean;
}

const formatIcons: Record<string, React.ElementType> = {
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

interface ProcessingStatusConfig {
  label: string;
  description: string;
  icon: React.ElementType;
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
        variant: "default" as const,
        className: "bg-green-600",
      };
    case "processing":
      return {
        label: t("documentDetail.ai.status.processing"),
        description: t("documentDetail.ai.status.processingDesc"),
        icon: IconLoader2,
        variant: "secondary" as const,
        className: "",
        iconClassName: "animate-spin",
      };
    case "failed":
      return {
        label: t("documentDetail.ai.status.failed"),
        description: t("documentDetail.ai.status.failedDesc"),
        icon: IconCircleX,
        variant: "destructive" as const,
        className: "",
      };
    default:
      return {
        label: t("documentDetail.ai.status.pending"),
        description: t("documentDetail.ai.status.pendingDesc"),
        icon: IconCircleDashed,
        variant: "outline" as const,
        className: "",
      };
  }
}


export function DocumentDetailClient({
  document,
  labResults,
  isEditMode: initialEditMode,
}: DocumentDetailClientProps) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const { setDynamicLabel, clearDynamicLabel } = useBreadcrumb();
  const [isEditDialogOpen, setIsEditDialogOpen] = React.useState(initialEditMode);
  const [isRetrying, setIsRetrying] = React.useState(false);
  const [aiSectionOpen, setAiSectionOpen] = React.useState(true);

  // Sync edit mode with URL parameter
  React.useEffect(() => {
    if (initialEditMode) {
      setIsEditDialogOpen(true);
    }
  }, [initialEditMode]);

  // Set breadcrumb label for document ID (title + extension)
  React.useEffect(() => {
    const extension = document.file_format ? `.${document.file_format}` : '';
    const label = `${document.title}${extension}`;
    setDynamicLabel(document.id, label);
    return () => clearDynamicLabel(document.id);
  }, [document.id, document.title, document.file_format, setDynamicLabel, clearDynamicLabel]);

  const FormatIcon = formatIcons[document.file_format] ?? IconFile;
  const hasAiData = document.ai_summary || document.extracted_text || labResults.length > 0;
  const abnormalCount = labResults.filter(r => r.status === "high" || r.status === "low").length;
  const statusConfig = getProcessingStatusConfig(document.processing_status, t);
  const StatusIcon = statusConfig.icon;

  const handleRetryProcessing = async () => {
    setIsRetrying(true);
    try {
      const result = await retryDocumentProcessing(document.id);
      if (result.success) {
        toast.success(t("documentDetail.ai.processingStarted"), {
          description: t("documentDetail.ai.processingStartedDesc"),
        });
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
    <div className="space-y-4">
      {/* Edit Button */}
      <Button
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => setIsEditDialogOpen(true)}
      >
        <IconPencil className="me-2 h-4 w-4" />
        {t("common.edit")}
      </Button>

      {/* Document Details Section - Asset Metadata Style */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("documentDetail.details")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {/* Metadata List */}
          <div className="divide-y divide-border">
            {/* File Info Row */}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">{t("documentDetail.file")}</span>
              <div className="flex items-center gap-2 text-sm">
                <FormatIcon className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{document.file_name}</span>
                <Badge variant="secondary" className="text-[10px] font-normal">
                  {document.file_format.toUpperCase()}
                </Badge>
              </div>
            </div>

            {/* Size Row */}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">{t("documentDetail.size")}</span>
              <span className="text-sm">{formatFileSize(document.file_size_bytes, t("documentDetail.unknown"))}</span>
            </div>

            {/* Document Date Row */}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">{t("documentDetail.documentDate")}</span>
              <span className="text-sm">
                {document.document_date ? formatDate(document.document_date, locale) : (
                  <span className="text-muted-foreground/60">—</span>
                )}
              </span>
            </div>

            {/* Facility Row */}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">{t("documentDetail.facility")}</span>
              <span className="text-sm">
                {document.hospital_name || <span className="text-muted-foreground/60">—</span>}
              </span>
            </div>

            {/* Doctor Row */}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">{t("documentDetail.doctor")}</span>
              <span className="text-sm">
                {document.doctor_name || <span className="text-muted-foreground/60">—</span>}
              </span>
            </div>

            {/* Tags Row */}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">{t("documentDetail.tags")}</span>
              <div className="flex items-center gap-1.5">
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

            {/* Notes Row - only if present */}
            {document.notes && (
              <div className="px-4 py-3">
                <span className="text-sm text-muted-foreground block mb-1.5">{t("documentDetail.notes")}</span>
                <p className="text-sm whitespace-pre-wrap leading-relaxed">{document.notes}</p>
              </div>
            )}

            {/* Timestamps Row */}
            <div className="flex items-center justify-between px-4 py-3 bg-muted/30">
              <span className="text-sm text-muted-foreground">{t("documentDetail.uploaded")}</span>
              <span className="text-sm text-muted-foreground">{formatDateTime(document.created_at, locale)}</span>
            </div>

            {document.updated_at !== document.created_at && (
              <div className="flex items-center justify-between px-4 py-3 bg-muted/30">
                <span className="text-sm text-muted-foreground">{t("documentDetail.modified")}</span>
                <span className="text-sm text-muted-foreground">{formatDateTime(document.updated_at, locale)}</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* AI Analysis Section */}
      <Card>
        <Collapsible open={aiSectionOpen} onOpenChange={setAiSectionOpen}>
          <CollapsibleTrigger asChild>
            <CardHeader className="pb-3 cursor-pointer hover:bg-muted/50 transition-colors">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <IconSparkles className="h-4 w-4 text-primary" />
                  <CardTitle className="text-base">{t("documentDetail.ai.title")}</CardTitle>
                  {abnormalCount > 0 && (
                    <Badge variant="destructive" className="text-xs">
                      {abnormalCount} {t("documentDetail.ai.abnormal")}
                    </Badge>
                  )}
                </div>
                <Badge variant="outline" className="text-xs">
                  {aiSectionOpen ? t("documentDetail.ai.hide") : t("documentDetail.ai.show")}
                </Badge>
              </div>
              <CardDescription>{t("documentDetail.ai.description")}</CardDescription>
            </CardHeader>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent className="space-y-4">
              {/* Processing Status */}
              <div className="flex items-center gap-3 p-3 rounded-lg border">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <StatusIcon className={`h-5 w-5 ${statusConfig.iconClassName ?? ""}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">{t("documentDetail.ai.processingStatus")}</p>
                    <Badge variant={statusConfig.variant} className={statusConfig.className}>
                      {statusConfig.label}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {statusConfig.description}
                  </p>
                </div>
                {document.processing_status !== "processing" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRetryProcessing}
                    disabled={isRetrying}
                  >
                    {isRetrying ? (
                      <>
                        <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                        {t("documentDetail.ai.processingBtn")}
                      </>
                    ) : (
                      <>
                        <IconSparkles className="me-2 h-4 w-4" />
                        {document.processing_status === "completed"
                          ? t("documentDetail.ai.reanalyze")
                          : document.processing_status === "failed"
                            ? t("documentDetail.ai.retry")
                            : t("documentDetail.ai.process")}
                      </>
                    )}
                  </Button>
                )}
              </div>

              {!hasAiData ? (
                <div className="text-center py-6 text-muted-foreground">
                  <IconSparkles className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">{t("documentDetail.ai.noInsights")}</p>
                  <p className="text-xs">
                    {document.processing_status === "processing"
                      ? t("documentDetail.ai.beingProcessed")
                      : t("documentDetail.ai.clickProcess")}
                  </p>
                </div>
              ) : (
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

                  {/* Lab Results Table */}
                  {labResults.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium mb-2">{t("documentDetail.ai.labResults")} ({labResults.length})</h4>
                      <div className="rounded-lg border overflow-hidden">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="text-xs">{t("documentDetail.ai.biomarker")}</TableHead>
                              <TableHead className="text-xs">{t("documentDetail.ai.value")}</TableHead>
                              <TableHead className="text-xs">{t("documentDetail.ai.referenceRange")}</TableHead>
                              <TableHead className="text-xs text-end">{t("documentDetail.ai.statusLabel")}</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {labResults.map((result) => (
                              <TableRow key={result.id}>
                                <TableCell className="text-sm font-medium">
                                  {result.test_name}
                                </TableCell>
                                <TableCell className="text-sm">
                                  {result.value} <span className="text-muted-foreground">{result.unit}</span>
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground">
                                  {result.reference_min !== null && result.reference_max !== null ? (
                                    `${result.reference_min} - ${result.reference_max}`
                                  ) : (
                                    "—"
                                  )}
                                </TableCell>
                                <TableCell className="text-end">
                                  {result.status === "normal" ? (
                                    <Badge variant="outline" className="text-green-600 border-green-200 bg-green-50">
                                      <IconCheck className="h-3 w-3 me-1" />
                                      {t("documentDetail.ai.normal")}
                                    </Badge>
                                  ) : result.status === "high" ? (
                                    <Badge variant="outline" className="text-red-600 border-red-200 bg-red-50">
                                      <IconAlertTriangle className="h-3 w-3 me-1" />
                                      {t("documentDetail.ai.high")}
                                    </Badge>
                                  ) : result.status === "low" ? (
                                    <Badge variant="outline" className="text-amber-600 border-amber-200 bg-amber-50">
                                      <IconAlertTriangle className="h-3 w-3 me-1" />
                                      {t("documentDetail.ai.low")}
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="text-muted-foreground">
                                      {t("documentDetail.unknown")}
                                    </Badge>
                                  )}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  )}

                  {/* Medical Disclaimer */}
                  <Alert>
                    <IconInfoCircle className="h-4 w-4" />
                    <AlertDescription className="text-xs">
                      {t("documentDetail.ai.disclaimer")}
                    </AlertDescription>
                  </Alert>
                </>
              )}
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </Card>

      {/* Edit Dialog */}
      <DocumentEditDialog
        document={document}
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
      />
    </div>
  );
}
