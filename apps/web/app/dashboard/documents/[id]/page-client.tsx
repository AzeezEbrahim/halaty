"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useBreadcrumb } from "@/components/breadcrumb-context";
import {
  IconFile,
  IconFileTypePdf,
  IconPhoto,
  IconPencil,
  IconTrash,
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
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DocumentForm } from "@/components/documents/document-form";
import { deleteDocument } from "@/lib/actions/documents";
import { retryDocumentProcessing } from "@/lib/actions/process-document";
import type { Document, LabResultWithStatus } from "@/lib/queries/documents";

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

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "Unknown";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateString: string | null): string {
  if (!dateString) return "Not specified";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTime(dateString: string | null): string {
  if (!dateString) return "Not specified";
  return new Date(dateString).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getProcessingStatusConfig(status: string) {
  switch (status) {
    case "completed":
      return {
        label: "Processed",
        description: "AI analysis complete",
        icon: IconCircleCheck,
        variant: "default" as const,
        className: "bg-green-600",
      };
    case "processing":
      return {
        label: "Processing",
        description: "AI is analyzing this document...",
        icon: IconLoader2,
        variant: "secondary" as const,
        className: "",
        iconClassName: "animate-spin",
      };
    case "failed":
      return {
        label: "Failed",
        description: "AI processing encountered an error",
        icon: IconCircleX,
        variant: "destructive" as const,
        className: "",
      };
    default:
      return {
        label: "Pending",
        description: "Waiting to be processed",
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
  const { setDynamicLabel, clearDynamicLabel } = useBreadcrumb();
  const [isEditMode, setIsEditMode] = React.useState(initialEditMode);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [isRetrying, setIsRetrying] = React.useState(false);
  const [aiSectionOpen, setAiSectionOpen] = React.useState(true);
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);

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
  const statusConfig = getProcessingStatusConfig(document.processing_status);
  const StatusIcon = statusConfig.icon;

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteDocument(document.id);
      if (result.success) {
        toast.success("Document deleted successfully");
        router.push("/dashboard/documents");
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to delete document");
      }
    } catch {
      toast.error("An error occurred while deleting the document");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEditSuccess = () => {
    setIsEditMode(false);
    router.refresh();
  };

  const handleRetryProcessing = async () => {
    setIsRetrying(true);
    try {
      const result = await retryDocumentProcessing(document.id);
      if (result.success) {
        toast.success("AI processing started", {
          description: "You'll be notified when analysis is complete.",
        });
        router.refresh();
      } else {
        toast.error("Failed to retry processing", {
          description: result.error,
        });
      }
    } catch {
      toast.error("An error occurred while retrying");
    } finally {
      setIsRetrying(false);
    }
  };

  if (isEditMode) {
    return (
      <DocumentForm
        document={document}
        onSuccess={handleEditSuccess}
        onCancel={() => setIsEditMode(false)}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Actions Section */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Actions</CardTitle>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={() => setIsEditMode(true)}
          >
            <IconPencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1 text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={() => setShowDeleteConfirm(true)}
            disabled={isDeleting}
          >
            <IconTrash className="mr-2 h-4 w-4" />
            {isDeleting ? "Deleting..." : "Delete"}
          </Button>

          <ConfirmDialog
            open={showDeleteConfirm}
            onOpenChange={setShowDeleteConfirm}
            title="Delete Document"
            description="Are you sure you want to delete this document? This action cannot be undone."
            confirmLabel="Delete"
            variant="destructive"
            onConfirm={handleDelete}
            isLoading={isDeleting}
          />
        </CardContent>
      </Card>

      {/* Document Details Section - Asset Metadata Style */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Details</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {/* Metadata List */}
          <div className="divide-y divide-border">
            {/* File Info Row */}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">File</span>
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
              <span className="text-sm text-muted-foreground">Size</span>
              <span className="text-sm">{formatFileSize(document.file_size_bytes)}</span>
            </div>

            {/* Document Date Row */}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">Document Date</span>
              <span className="text-sm">
                {document.document_date ? formatDate(document.document_date) : (
                  <span className="text-muted-foreground/60">—</span>
                )}
              </span>
            </div>

            {/* Facility Row */}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">Facility</span>
              <span className="text-sm">
                {document.hospital_name || <span className="text-muted-foreground/60">—</span>}
              </span>
            </div>

            {/* Doctor Row */}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">Doctor</span>
              <span className="text-sm">
                {document.doctor_name || <span className="text-muted-foreground/60">—</span>}
              </span>
            </div>

            {/* Tags Row */}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">Tags</span>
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
                <span className="text-sm text-muted-foreground block mb-1.5">Notes</span>
                <p className="text-sm whitespace-pre-wrap leading-relaxed">{document.notes}</p>
              </div>
            )}

            {/* Timestamps Row */}
            <div className="flex items-center justify-between px-4 py-3 bg-muted/30">
              <span className="text-sm text-muted-foreground">Uploaded</span>
              <span className="text-sm text-muted-foreground">{formatDateTime(document.created_at)}</span>
            </div>

            {document.updated_at !== document.created_at && (
              <div className="flex items-center justify-between px-4 py-3 bg-muted/30">
                <span className="text-sm text-muted-foreground">Modified</span>
                <span className="text-sm text-muted-foreground">{formatDateTime(document.updated_at)}</span>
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
                  <CardTitle className="text-base">AI Analysis</CardTitle>
                  {abnormalCount > 0 && (
                    <Badge variant="destructive" className="text-xs">
                      {abnormalCount} abnormal
                    </Badge>
                  )}
                </div>
                <Badge variant="outline" className="text-xs">
                  {aiSectionOpen ? "Hide" : "Show"}
                </Badge>
              </div>
              <CardDescription>AI-extracted insights and values</CardDescription>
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
                    <p className="text-sm font-medium">Processing Status</p>
                    <Badge variant={statusConfig.variant} className={statusConfig.className}>
                      {statusConfig.label}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {statusConfig.description}
                  </p>
                </div>
                {(document.processing_status === "failed" || document.processing_status === "pending") && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRetryProcessing}
                    disabled={isRetrying}
                  >
                    {isRetrying ? (
                      <>
                        <IconLoader2 className="mr-2 h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <IconSparkles className="mr-2 h-4 w-4" />
                        {document.processing_status === "failed" ? "Retry" : "Process"}
                      </>
                    )}
                  </Button>
                )}
              </div>

              {!hasAiData ? (
                <div className="text-center py-6 text-muted-foreground">
                  <IconSparkles className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No AI insights available yet</p>
                  <p className="text-xs">
                    {document.processing_status === "processing"
                      ? "Document is being processed..."
                      : "Click Process above to enable AI analysis"}
                  </p>
                </div>
              ) : (
                <>
                  {/* AI Summary */}
                  {document.ai_summary && (
                    <div>
                      <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
                        <IconSparkles className="h-4 w-4" />
                        Summary
                      </h4>
                      <div className="p-3 rounded-lg bg-muted/50 text-sm">
                        <p className="whitespace-pre-wrap">{document.ai_summary}</p>
                      </div>
                    </div>
                  )}

                  {/* Lab Results Table */}
                  {labResults.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium mb-2">Lab Results ({labResults.length})</h4>
                      <div className="rounded-lg border overflow-hidden">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="text-xs">Biomarker</TableHead>
                              <TableHead className="text-xs">Value</TableHead>
                              <TableHead className="text-xs">Reference Range</TableHead>
                              <TableHead className="text-xs text-right">Status</TableHead>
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
                                <TableCell className="text-right">
                                  {result.status === "normal" ? (
                                    <Badge variant="outline" className="text-green-600 border-green-200 bg-green-50">
                                      <IconCheck className="h-3 w-3 mr-1" />
                                      Normal
                                    </Badge>
                                  ) : result.status === "high" ? (
                                    <Badge variant="outline" className="text-red-600 border-red-200 bg-red-50">
                                      <IconAlertTriangle className="h-3 w-3 mr-1" />
                                      High
                                    </Badge>
                                  ) : result.status === "low" ? (
                                    <Badge variant="outline" className="text-amber-600 border-amber-200 bg-amber-50">
                                      <IconAlertTriangle className="h-3 w-3 mr-1" />
                                      Low
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="text-muted-foreground">
                                      Unknown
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
                      AI analysis is for informational purposes only. This is not medical advice.
                      Always consult with your healthcare provider to verify results and discuss any concerns.
                    </AlertDescription>
                  </Alert>
                </>
              )}
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </Card>
    </div>
  );
}
