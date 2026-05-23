"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useBreadcrumb } from "@/components/breadcrumb-context";
import {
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
  IconPill,
  IconHeartbeat,
  IconStethoscope,
  IconFlask,
  IconX,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { Input } from "@workspace/ui/components/input";
import {
  Card,
  CardContent,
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";

import { createBrowserClient } from "@workspace/supabase/client";
import { DocumentEditDialog } from "@/components/documents/document-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { BatchReviewDialog } from "@/components/documents/batch-review-dialog";
import { deleteDocument } from "@/lib/actions/documents";
import { retryDocumentProcessing } from "@/lib/actions/process-document";
import {
  updateLabResult,
  confirmLabResult,
  requestAIFix,
  requestAIFixBatch,
  deleteLabResult,
  deleteVitalSign,
  deleteDiagnosis,
} from "@/lib/actions/lab-results";
import { deleteMedication } from "@/lib/actions/medications";
import type { LabResultSuggestion } from "@/lib/ai/client";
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

/** Translate known AI notes patterns to the user's locale */
function translateAiNotes(notes: string, t: (key: string) => string): string {
  if (notes === "Value extracted without unit") return t("documentDetail.ai.aiNoteValueNoUnit");
  if (notes === "Unit truncated in source text") return t("documentDetail.ai.aiNoteUnitTruncated");
  if (notes.startsWith("Unit incomplete in source text")) return t("documentDetail.ai.aiNoteUnitIncomplete");
  if (notes.startsWith("OCR misread") || notes.startsWith("OCR read")) return t("documentDetail.ai.aiNoteOcrMisread");
  if (notes.startsWith("Vision corrected")) return t("documentDetail.ai.aiNoteVisionCorrected");
  if (notes.startsWith("Unit mismatch")) return t("documentDetail.ai.aiNoteUnitMismatch");
  if (notes.startsWith("Unit ") && notes.includes("is unusual")) return t("documentDetail.ai.aiNoteUnitUnusual");
  if (notes.startsWith("Heuristic")) return t("documentDetail.ai.aiNoteHeuristic");
  return notes;
}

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

function formatFileSize(bytes: number | null, unknownText: string = "Unknown"): string {
  if (!bytes) return unknownText;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTime(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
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

// ─── Review Popover (for flagged rows) ──────────────────────────────────

interface ReviewPopoverProps {
  result: LabResultWithStatus;
  documentId: string;
  onEdit: () => void;
  t: (key: string) => string;
}

function ReviewPopover({ result, documentId, onEdit, t }: ReviewPopoverProps) {
  const router = useRouter();
  const [isConfirming, setIsConfirming] = React.useState(false);
  const [isFixing, setIsFixing] = React.useState(false);
  const [suggestion, setSuggestion] = React.useState<LabResultSuggestion | null>(null);
  const [isAccepting, setIsAccepting] = React.useState(false);
  const [open, setOpen] = React.useState(false);

  const refreshAndScrollBack = React.useCallback((entityId: string) => {
    router.refresh();
    // After React re-renders with fresh data, scroll the row back into view
    requestAnimationFrame(() => {
      setTimeout(() => {
        const row = document.querySelector(`[data-entity-id="${entityId}"]`);
        row?.scrollIntoView({ block: "center", behavior: "instant" });
      }, 100);
    });
  }, [router]);

  const handleConfirm = async () => {
    setIsConfirming(true);
    try {
      const res = await confirmLabResult(result.id);
      if (res.success) {
        toast.success(t("documentDetail.ai.confirmSuccess"));
        setOpen(false);
        refreshAndScrollBack(result.id);
      } else {
        toast.error(t("documentDetail.ai.confirmError"));
      }
    } catch {
      toast.error(t("documentDetail.ai.confirmError"));
    } finally {
      setIsConfirming(false);
    }
  };

  const handleFixWithAI = async () => {
    setIsFixing(true);
    setSuggestion(null);
    try {
      const res = await requestAIFix(result.id, documentId);
      if (res.success && res.data?.suggestions?.length) {
        setSuggestion(res.data.suggestions[0] ?? null);
      } else if (res.success) {
        toast.info(t("documentDetail.ai.noChanges"));
      } else {
        toast.error(res.error?._form?.[0] ?? t("documentDetail.ai.editError"));
      }
    } catch {
      toast.error(t("documentDetail.ai.editError"));
    } finally {
      setIsFixing(false);
    }
  };

  const handleAcceptSuggestion = async () => {
    if (!suggestion) return;
    setIsAccepting(true);
    try {
      const input: Record<string, unknown> = { needsReview: false, verifiedByUser: true, aiNotes: null };
      if (suggestion.suggested_value != null) input.value = suggestion.suggested_value;
      if (suggestion.suggested_unit != null) input.unit = suggestion.suggested_unit;
      if (suggestion.suggested_ref_min !== undefined) input.referenceMin = suggestion.suggested_ref_min;
      if (suggestion.suggested_ref_max !== undefined) input.referenceMax = suggestion.suggested_ref_max;
      if (suggestion.suggested_is_abnormal != null) input.isAbnormal = suggestion.suggested_is_abnormal;

      const res = await updateLabResult(result.id, input);
      if (res.success) {
        toast.success(t("documentDetail.ai.editSuccess"));
        setOpen(false);
        setSuggestion(null);
        refreshAndScrollBack(result.id);
      } else {
        toast.error(t("documentDetail.ai.editError"));
      }
    } catch {
      toast.error(t("documentDetail.ai.editError"));
    } finally {
      setIsAccepting(false);
    }
  };

  const hasChanges = suggestion && (
    (suggestion.suggested_value != null && suggestion.suggested_value !== suggestion.current_value) ||
    (suggestion.suggested_unit != null && suggestion.suggested_unit !== suggestion.current_unit) ||
    (suggestion.suggested_ref_min !== undefined && suggestion.suggested_ref_min !== suggestion.current_ref_min) ||
    (suggestion.suggested_ref_max !== undefined && suggestion.suggested_ref_max !== suggestion.current_ref_max)
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Badge
          variant="outline"
          className="text-[10px] h-5 px-1.5 border-amber-500/50 text-amber-600 cursor-pointer hover:bg-amber-500/10 transition-colors"
        >
          {t("documentDetail.ai.review")}
        </Badge>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="end">
        <div className="space-y-3">
          {/* AI Notes */}
          {result.ai_notes && (
            <div className="flex items-start gap-2 p-2 rounded-md bg-amber-500/10 text-sm">
              <IconAlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              <span>{translateAiNotes(result.ai_notes, t)}</span>
            </div>
          )}

          {/* Suggestion diff view */}
          {suggestion && hasChanges ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">{t("documentDetail.ai.aiSuggestion")}</p>
              <div className="space-y-1.5 text-sm">
                {suggestion.suggested_value != null && suggestion.suggested_value !== suggestion.current_value && (
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground w-14 shrink-0">{t("documentDetail.ai.value")}:</span>
                    <span className="line-through text-red-500 font-mono">{suggestion.current_value}</span>
                    <span className="text-green-600 font-bold font-mono">{suggestion.suggested_value}</span>
                  </div>
                )}
                {suggestion.suggested_unit != null && suggestion.suggested_unit !== suggestion.current_unit && (
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground w-14 shrink-0">{t("documentDetail.ai.unit")}:</span>
                    <span className="line-through text-red-500">{suggestion.current_unit ?? "—"}</span>
                    <span className="text-green-600 font-bold">{suggestion.suggested_unit}</span>
                  </div>
                )}
                {suggestion.suggested_ref_min !== undefined && suggestion.suggested_ref_min !== suggestion.current_ref_min && (
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground w-14 shrink-0">{t("documentDetail.ai.refMin")}:</span>
                    <span className="line-through text-red-500 font-mono">{suggestion.current_ref_min ?? "—"}</span>
                    <span className="text-green-600 font-bold font-mono">{suggestion.suggested_ref_min ?? "—"}</span>
                  </div>
                )}
                {suggestion.suggested_ref_max !== undefined && suggestion.suggested_ref_max !== suggestion.current_ref_max && (
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground w-14 shrink-0">{t("documentDetail.ai.refMax")}:</span>
                    <span className="line-through text-red-500 font-mono">{suggestion.current_ref_max ?? "—"}</span>
                    <span className="text-green-600 font-bold font-mono">{suggestion.suggested_ref_max ?? "—"}</span>
                  </div>
                )}
              </div>
              {suggestion.reasoning && (
                <p className="text-xs text-muted-foreground italic">{suggestion.reasoning}</p>
              )}
              {suggestion.confidence > 0 && (
                <p className="text-xs text-muted-foreground">
                  {t("documentDetail.ai.aiConfidence")}: {Math.round(suggestion.confidence * 100)}%
                </p>
              )}
              <div className="flex gap-2 pt-1">
                <Button size="sm" className="flex-1 h-7 text-xs" onClick={handleAcceptSuggestion} disabled={isAccepting}>
                  {isAccepting ? <IconLoader2 className="h-3 w-3 animate-spin me-1" /> : <IconCheck className="h-3 w-3 me-1" />}
                  {t("documentDetail.ai.accept")}
                </Button>
                <Button size="sm" variant="outline" className="flex-1 h-7 text-xs" onClick={() => setSuggestion(null)}>
                  {t("documentDetail.ai.reject")}
                </Button>
              </div>
            </div>
          ) : suggestion && !hasChanges ? (
            <div className="space-y-2">
              <div className="text-sm text-muted-foreground text-center py-2">
                <IconCircleCheck className="h-5 w-5 text-green-500 mx-auto mb-1" />
                <p>{t("documentDetail.ai.noChanges")}</p>
              </div>
              <Button size="sm" className="w-full h-7 text-xs" onClick={handleConfirm} disabled={isConfirming}>
                {isConfirming ? <IconLoader2 className="h-3 w-3 animate-spin me-1" /> : <IconCheck className="h-3 w-3 me-1" />}
                {t("documentDetail.ai.confirm")}
              </Button>
            </div>
          ) : null}

          {/* Action buttons (shown when no suggestion is displayed) */}
          {!suggestion && (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                className="flex-1 h-7 text-xs"
                onClick={handleConfirm}
                disabled={isConfirming}
              >
                {isConfirming ? <IconLoader2 className="h-3 w-3 animate-spin me-1" /> : <IconCheck className="h-3 w-3 me-1" />}
                {t("documentDetail.ai.confirm")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1 h-7 text-xs"
                onClick={() => { onEdit(); setOpen(false); }}
              >
                <IconPencil className="h-3 w-3 me-1" />
                {t("documentDetail.ai.edit")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1 h-7 text-xs"
                onClick={handleFixWithAI}
                disabled={isFixing}
              >
                {isFixing ? <IconLoader2 className="h-3 w-3 animate-spin me-1" /> : <IconSparkles className="h-3 w-3 me-1" />}
                {isFixing ? t("documentDetail.ai.fixingWithAI") : t("documentDetail.ai.fixWithAI")}
              </Button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ─── Row delete button (for AI-extracted rows) ─────────────────────────────

function RowDeleteButton({
  onDelete,
  confirmMessage,
  successMessage,
  errorMessage,
  ariaLabel,
}: {
  onDelete: () => Promise<{ success: boolean; error?: { _form?: string[] } }>;
  confirmMessage: string;
  successMessage: string;
  errorMessage: string;
  ariaLabel: string;
}) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = React.useState(false);

  const handleClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(confirmMessage)) return;
    setIsDeleting(true);
    try {
      const res = await onDelete();
      if (res.success) {
        toast.success(successMessage);
        router.refresh();
      } else {
        toast.error(res.error?._form?.[0] ?? errorMessage);
      }
    } catch {
      toast.error(errorMessage);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-destructive/10 disabled:opacity-50"
      onClick={handleClick}
      disabled={isDeleting}
    >
      {isDeleting ? (
        <IconLoader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
      ) : (
        <IconTrash className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
      )}
    </button>
  );
}

// ─── Lab Results Table (with inline edit + review) ──────────────────────

interface EditValues {
  value: string;
  unit: string;
  referenceMin: string;
  referenceMax: string;
  // When editing in normalized view, store info to reverse-convert back to raw
  isNormalizedEdit: boolean;
  rawUnit: string;
  conversionFactor: number | null; // normalized_value / raw_value
}

function LabResultsTable({ labResults, documentId, t }: { labResults: LabResultWithStatus[]; documentId: string; t: (key: string) => string }) {
  const router = useRouter();
  const { hoveredEntityId, setHoveredEntityId } = useBboxHighlight();
  const [showNormalized, setShowNormalized] = React.useState(false);
  const [editingRowId, setEditingRowId] = React.useState<string | null>(null);
  const [editValues, setEditValues] = React.useState<EditValues>({
    value: "", unit: "", referenceMin: "", referenceMax: "",
    isNormalizedEdit: false, rawUnit: "", conversionFactor: null,
  });
  const [isSaving, setIsSaving] = React.useState(false);

  if (labResults.length === 0) {
    return <EmptyState t={t} />;
  }

  const hasNormalized = labResults.some((r) => r.normalized_value != null);

  // Populate edit fields from the currently active view (raw or normalized)
  const startEdit = (result: LabResultWithStatus) => {
    setEditingRowId(result.id);
    if (showNormalized && result.normalized_value != null && result.value != null && result.value !== 0) {
      // Editing in normalized view — show normalized values, store factor for reverse-convert
      const factor = result.normalized_value / result.value;
      setEditValues({
        value: String(result.normalized_value),
        unit: result.canonical_unit ?? result.unit ?? "",
        referenceMin: result.reference_min != null ? String(result.reference_min) : "",
        referenceMax: result.reference_max != null ? String(result.reference_max) : "",
        isNormalizedEdit: true,
        rawUnit: result.unit ?? "",
        conversionFactor: factor,
      });
    } else {
      // Editing in raw view — show raw values
      setEditValues({
        value: String(result.value ?? ""),
        unit: result.unit ?? "",
        referenceMin: (result.original_reference_min ?? result.reference_min) != null
          ? String(result.original_reference_min ?? result.reference_min)
          : "",
        referenceMax: (result.original_reference_max ?? result.reference_max) != null
          ? String(result.original_reference_max ?? result.reference_max)
          : "",
        isNormalizedEdit: false,
        rawUnit: "",
        conversionFactor: null,
      });
    }
  };

  const cancelEdit = () => {
    setEditingRowId(null);
  };

  // Auto-compute is_abnormal when editing
  const computedIsAbnormal = React.useMemo(() => {
    const val = parseFloat(editValues.value);
    const min = editValues.referenceMin ? parseFloat(editValues.referenceMin) : null;
    const max = editValues.referenceMax ? parseFloat(editValues.referenceMax) : null;
    if (isNaN(val)) return false;
    if (min != null && !isNaN(min) && val < min) return true;
    if (max != null && !isNaN(max) && val > max) return true;
    return false;
  }, [editValues]);

  // Save writes to raw fields. When editing in normalized view, reverse-converts first.
  const handleSave = async () => {
    if (!editingRowId) return;
    setIsSaving(true);
    try {
      const input: Record<string, unknown> = { verifiedByUser: true };
      const val = parseFloat(editValues.value);
      const refMin = editValues.referenceMin ? parseFloat(editValues.referenceMin) : null;
      const refMax = editValues.referenceMax ? parseFloat(editValues.referenceMax) : null;

      if (editValues.isNormalizedEdit && editValues.conversionFactor) {
        // Reverse-convert from normalized → raw before saving
        const factor = editValues.conversionFactor;
        if (!isNaN(val)) input.value = val / factor;
        input.unit = editValues.rawUnit; // preserve original raw unit
        input.referenceMin = refMin != null && !isNaN(refMin) ? refMin / factor : null;
        input.referenceMax = refMax != null && !isNaN(refMax) ? refMax / factor : null;
      } else {
        // Direct raw edit
        if (!isNaN(val)) input.value = val;
        if (editValues.unit) input.unit = editValues.unit;
        input.referenceMin = refMin;
        input.referenceMax = refMax;
      }

      const savedId = editingRowId;
      const res = await updateLabResult(editingRowId, input);
      if (res.success) {
        toast.success(t("documentDetail.ai.editSuccess"));
        setEditingRowId(null);
        router.refresh();
        requestAnimationFrame(() => {
          setTimeout(() => {
            const row = document.querySelector(`[data-entity-id="${savedId}"]`);
            row?.scrollIntoView({ block: "center", behavior: "instant" });
          }, 100);
        });
      } else {
        toast.error(t("documentDetail.ai.editError"));
      }
    } catch {
      toast.error(t("documentDetail.ai.editError"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      {hasNormalized && (
        <div className="flex items-center justify-end px-1">
          <Button
            variant={showNormalized ? "default" : "outline"}
            size="sm"
            className="h-8 text-xs gap-1.5"
            onClick={() => setShowNormalized((v) => !v)}
          >
            <IconSparkles className="h-3.5 w-3.5" />
            {showNormalized ? t("documentDetail.ai.showRaw") : t("documentDetail.ai.showNormalized")}
          </Button>
        </div>
      )}
      <div className="rounded-lg border overflow-auto max-h-[60vh] [&>[data-slot=table-container]]:overflow-visible">
        <Table>
          <TableHeader className="sticky top-0 z-20">
            <TableRow className="bg-background">
              <TableHead className="text-xs bg-background">{showNormalized ? t("documentDetail.ai.normBiomarker") : t("documentDetail.ai.biomarker")}</TableHead>
              <TableHead className="text-xs text-center bg-background">{showNormalized ? t("documentDetail.ai.normValue") : t("documentDetail.ai.value")}</TableHead>
              <TableHead className="text-xs text-center bg-background">{showNormalized ? t("documentDetail.ai.normUnit") : t("documentDetail.ai.unit")}</TableHead>
              <TableHead className="text-xs text-center bg-background">{showNormalized ? t("documentDetail.ai.normRefMin") : t("documentDetail.ai.refMin")}</TableHead>
              <TableHead className="text-xs text-center bg-background">{showNormalized ? t("documentDetail.ai.normRefMax") : t("documentDetail.ai.refMax")}</TableHead>
              <TableHead className="text-xs text-center bg-background">{t("documentDetail.ai.statusLabel")}</TableHead>
              <TableHead className="text-xs text-center bg-background">{t("documentDetail.ai.flags")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {labResults.map((result) => {
              const isEditing = editingRowId === result.id;

              if (isEditing) {
                return (
                  <TableRow key={result.id} data-entity-id={result.id} className="bg-muted/30">
                    <TableCell className="text-sm font-medium max-w-[140px] truncate">
                      <span className="truncate" title={result.test_name}>{result.test_name}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <Input
                        type="number"
                        step="any"
                        className="h-7 w-24 min-w-[5rem] font-mono text-sm mx-auto"
                        value={editValues.value}
                        onChange={(e) => setEditValues((v) => ({ ...v, value: e.target.value }))}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      <Input
                        className={cn("h-7 w-20 min-w-[4rem] text-sm mx-auto", editValues.isNormalizedEdit && "opacity-60")}
                        value={editValues.unit}
                        readOnly={editValues.isNormalizedEdit}
                        onChange={(e) => setEditValues((v) => ({ ...v, unit: e.target.value }))}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      <Input
                        type="number"
                        step="any"
                        className="h-7 w-24 min-w-[5rem] font-mono text-sm mx-auto"
                        value={editValues.referenceMin}
                        placeholder="—"
                        onChange={(e) => setEditValues((v) => ({ ...v, referenceMin: e.target.value }))}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      <Input
                        type="number"
                        step="any"
                        className="h-7 w-24 min-w-[5rem] font-mono text-sm mx-auto"
                        value={editValues.referenceMax}
                        placeholder="—"
                        onChange={(e) => setEditValues((v) => ({ ...v, referenceMax: e.target.value }))}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                        <StatusBadge status={computedIsAbnormal ? "abnormal" : "normal"} t={t} />
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={handleSave} disabled={isSaving}>
                          {isSaving ? <IconLoader2 className="h-3.5 w-3.5 animate-spin" /> : <IconCheck className="h-3.5 w-3.5 text-green-600" />}
                        </Button>
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={cancelEdit} disabled={isSaving}>
                          <IconX className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              }

              const displayValue = showNormalized
                ? (result.normalized_value ?? result.value)
                : result.value;
              const displayUnit = showNormalized
                ? (result.normalized_value != null ? result.canonical_unit : result.unit)
                : result.unit;

              // Reference range: prefer document-provided, fall back to DB-driven
              const hasDocRange = result.reference_min != null || result.reference_max != null;
              const hasDbRange = result.db_reference_min != null || result.db_reference_max != null;
              const refSource = hasDocRange ? 'document' : (hasDbRange ? 'database' : 'none');

              const displayRefMin = showNormalized
                ? (result.reference_min ?? result.db_reference_min)
                : (result.original_reference_min ?? result.reference_min ?? result.db_reference_min);
              const displayRefMax = showNormalized
                ? (result.reference_max ?? result.db_reference_max)
                : (result.original_reference_max ?? result.reference_max ?? result.db_reference_max);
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
                  "group cursor-pointer",
                  result.needs_review && "bg-amber-500/10",
                  hoveredEntityId === result.id && "bg-primary/10 ring-1 ring-primary/30",
                )}
                onMouseEnter={() => setHoveredEntityId(result.id)}
                onMouseLeave={() => setHoveredEntityId(null)}
              >
                <TableCell className={cn(
                  "text-sm font-medium max-w-[140px] truncate",
                  nameChanged && yellowCell,
                )}>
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
                <TableCell className={cn("text-sm font-mono text-center", valueChanged && yellowCell)}>
                  {valueChanged ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help">{displayValue}</span>
                      </TooltipTrigger>
                      <TooltipContent>Raw: {result.value} {result.unit}</TooltipContent>
                    </Tooltip>
                  ) : displayValue}
                </TableCell>
                <TableCell className={cn("text-sm text-muted-foreground text-center", unitChanged && yellowCell)}>
                  {unitChanged ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help">{displayUnit}</span>
                      </TooltipTrigger>
                      <TooltipContent>Raw: {result.unit}</TooltipContent>
                    </Tooltip>
                  ) : (displayUnit || "—")}
                </TableCell>
                <TableCell className={cn("text-sm font-mono text-muted-foreground text-center", refMinChanged && yellowCell)}>
                  {refMinChanged ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help">{displayRefMin != null ? String(displayRefMin) : "—"}</span>
                      </TooltipTrigger>
                      <TooltipContent>Raw: {result.original_reference_min != null ? String(result.original_reference_min) : "—"}</TooltipContent>
                    </Tooltip>
                  ) : refSource === 'database' ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help italic text-muted-foreground/70">{displayRefMin != null ? String(displayRefMin) : "—"}</span>
                      </TooltipTrigger>
                      <TooltipContent>{t('documents.refRangeDbSource') || 'Reference range from database (not from document)'}</TooltipContent>
                    </Tooltip>
                  ) : (displayRefMin !== null && displayRefMin !== undefined ? String(displayRefMin) : "—")}
                </TableCell>
                <TableCell className={cn("text-sm font-mono text-muted-foreground text-center", refMaxChanged && yellowCell)}>
                  {refMaxChanged ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help">{displayRefMax != null ? String(displayRefMax) : "—"}</span>
                      </TooltipTrigger>
                      <TooltipContent>Raw: {result.original_reference_max != null ? String(result.original_reference_max) : "—"}</TooltipContent>
                    </Tooltip>
                  ) : refSource === 'database' ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help italic text-muted-foreground/70">{displayRefMax != null ? String(displayRefMax) : "—"}</span>
                      </TooltipTrigger>
                      <TooltipContent>{t('documents.refRangeDbSource') || 'Reference range from database (not from document)'}</TooltipContent>
                    </Tooltip>
                  ) : (displayRefMax !== null && displayRefMax !== undefined ? String(displayRefMax) : "—")}
                </TableCell>
                <TableCell className="text-center">
                  <StatusBadge status={result.status} t={t} />
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex items-center justify-center gap-1">
                    <button
                      type="button"
                      className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-muted"
                      onClick={(e) => { e.stopPropagation(); startEdit(result); }}
                    >
                      <IconPencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </button>
                    <RowDeleteButton
                      onDelete={() => deleteLabResult(result.id)}
                      confirmMessage={t("documentDetail.ai.deleteRowConfirm")}
                      successMessage={t("documentDetail.ai.deleteRowSuccess")}
                      errorMessage={t("documentDetail.ai.deleteRowError")}
                      ariaLabel={t("documentDetail.ai.deleteRow")}
                    />
                    {result.needs_review ? (
                      <ReviewPopover
                        result={result}
                        documentId={documentId}
                        onEdit={() => startEdit(result)}
                        t={t}
                      />
                    ) : result.verified_by_user ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-green-500/50 text-green-600 cursor-default">
                            {t("documentDetail.ai.confirmed")}
                          </Badge>
                        </TooltipTrigger>
                        <TooltipContent>{t("documentDetail.ai.verified")}</TooltipContent>
                      </Tooltip>
                    ) : null}
                  </div>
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
            <TableHead className="text-xs text-center">{t("documentDetail.ai.dosageValue")}</TableHead>
            <TableHead className="text-xs text-center">{t("documentDetail.ai.unit")}</TableHead>
            <TableHead className="text-xs text-center">{t("documentDetail.ai.frequency")}</TableHead>
            <TableHead className="text-xs text-center">{t("documentDetail.ai.aiNotes")}</TableHead>
            <TableHead className="text-xs text-center">{t("documentDetail.ai.flags")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {medications.map((med) => {
            const flagged = !!med.ai_notes;
            return (
            <TableRow
              key={med.id}
              data-entity-id={med.id}
              className={cn("group cursor-pointer", flagged && "bg-amber-500/10")}
              onMouseEnter={() => setHoveredEntityId(med.id)}
              onMouseLeave={() => setHoveredEntityId(null)}
            >
              <TableCell className="text-sm font-medium">{med.name}</TableCell>
              <TableCell className="text-sm font-mono text-center">
                {med.dosage_amount ?? "—"}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground text-center">
                {med.dosage_unit ?? "—"}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground text-center">
                {med.frequency_count && med.frequency_unit
                  ? `${med.frequency_count}×/${med.frequency_unit}`
                  : "—"}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground text-center max-w-[150px] truncate" title={med.ai_notes ?? undefined}>
                {med.ai_notes ? (
                  <span className="flex items-center justify-center gap-1">
                    <IconAlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                    <span className="truncate">{med.ai_notes}</span>
                  </span>
                ) : "—"}
              </TableCell>
              <TableCell className="text-center">
                <div className="flex items-center justify-center">
                  <RowDeleteButton
                    onDelete={() => deleteMedication(med.id)}
                    confirmMessage={t("documentDetail.ai.deleteRowConfirm")}
                    successMessage={t("documentDetail.ai.deleteRowSuccess")}
                    errorMessage={t("documentDetail.ai.deleteRowError")}
                    ariaLabel={t("documentDetail.ai.deleteRow")}
                  />
                </div>
              </TableCell>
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
            <TableHead className="text-xs text-center">{t("documentDetail.ai.value")}</TableHead>
            <TableHead className="text-xs text-center">{t("documentDetail.ai.unit")}</TableHead>
            <TableHead className="text-xs text-center">{t("documentDetail.ai.aiNotes")}</TableHead>
            <TableHead className="text-xs text-center">{t("documentDetail.ai.flags")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {vitalSigns.map((vs) => {
            const flagged = !!vs.ai_notes;
            return (
            <TableRow
              key={vs.id}
              data-entity-id={vs.id}
              className={cn("group cursor-pointer", flagged && "bg-amber-500/10")}
              onMouseEnter={() => setHoveredEntityId(vs.id)}
              onMouseLeave={() => setHoveredEntityId(null)}
            >
              <TableCell className="text-sm font-medium">{vs.vital_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</TableCell>
              <TableCell className="text-sm font-mono text-center">
                {String(vs.value_primary ?? "—")}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground text-center">{vs.unit || "—"}</TableCell>
              <TableCell className="text-sm text-muted-foreground text-center max-w-[150px] truncate" title={vs.ai_notes ?? undefined}>
                {vs.ai_notes ? (
                  <span className="flex items-center justify-center gap-1">
                    <IconAlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                    <span className="truncate">{vs.ai_notes}</span>
                  </span>
                ) : "—"}
              </TableCell>
              <TableCell className="text-center">
                <div className="flex items-center justify-center">
                  <RowDeleteButton
                    onDelete={() => deleteVitalSign(vs.id)}
                    confirmMessage={t("documentDetail.ai.deleteRowConfirm")}
                    successMessage={t("documentDetail.ai.deleteRowSuccess")}
                    errorMessage={t("documentDetail.ai.deleteRowError")}
                    ariaLabel={t("documentDetail.ai.deleteRow")}
                  />
                </div>
              </TableCell>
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
            <TableHead className="text-xs text-center">{t("documentDetail.ai.flags")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {diagnoses.map((diag) => {
            const flagged = !!diag.ai_notes;
            return (
            <TableRow
              key={diag.id}
              data-entity-id={diag.id}
              className={cn("group cursor-pointer", flagged && "bg-amber-500/10")}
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
              <TableCell className="text-center">
                <div className="flex items-center justify-center gap-1">
                  {diag.needs_review && (
                    <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-amber-500/50 text-amber-600">
                      {t("documentDetail.ai.review")}
                    </Badge>
                  )}
                  <RowDeleteButton
                    onDelete={() => deleteDiagnosis(diag.id)}
                    confirmMessage={t("documentDetail.ai.deleteRowConfirm")}
                    successMessage={t("documentDetail.ai.deleteRowSuccess")}
                    errorMessage={t("documentDetail.ai.deleteRowError")}
                    ariaLabel={t("documentDetail.ai.deleteRow")}
                  />
                </div>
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
    return <span className="text-xs font-medium text-green-600 dark:text-green-400">{t("documentDetail.ai.normal")}</span>;
  }
  if (status === "abnormal") {
    return <span className="text-xs font-medium text-red-600 dark:text-red-400">{t("documentDetail.ai.abnormal")}</span>;
  }
  return <span className="text-xs text-muted-foreground">—</span>;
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
  const router = useRouter();
  const { setDynamicLabel, clearDynamicLabel } = useBreadcrumb();
  const [isEditDialogOpen, setIsEditDialogOpen] = React.useState(initialEditMode);
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);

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

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteDocument(document.id);
      if (result.success) {
        toast.success(t("documents.deleteSuccess"));
        router.push("/dashboard/documents");
      } else {
        toast.error(result.error?._form?.[0] ?? t("documents.deleteError"));
      }
    } catch {
      toast.error(t("documents.deleteError"));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex items-center gap-1.5 mt-1 shrink-0">
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5">
            <IconInfoCircle className="h-3.5 w-3.5" />
            {t("documentDetail.details")}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 p-0">
          <div className="divide-y divide-border text-sm">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-muted-foreground">{t("documentDetail.file")}</span>
              <span className="font-medium truncate max-w-[140px]">{document.file_name}</span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-muted-foreground">{t("documentDetail.size")}</span>
              <span>{formatFileSize(document.file_size_bytes, t("documentDetail.unknown"))}</span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-muted-foreground">{t("documentDetail.documentDate")}</span>
              <span>{document.document_date ? formatDate(document.document_date, locale) : "—"}</span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-muted-foreground">{t("documentDetail.facility")}</span>
              <span className="truncate max-w-[140px]">{document.hospital_name || "—"}</span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-muted-foreground">{t("documentDetail.doctor")}</span>
              <span className="truncate max-w-[140px]">{document.doctor_name || "—"}</span>
            </div>
            {document.tags && document.tags.length > 0 && (
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-muted-foreground">{t("documentDetail.tags")}</span>
                <div className="flex items-center gap-1 flex-wrap justify-end max-w-[160px]">
                  {document.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="text-[10px] font-normal">{tag}</Badge>
                  ))}
                </div>
              </div>
            )}
            {document.notes && (
              <div className="px-3 py-2">
                <span className="text-muted-foreground block mb-1">{t("documentDetail.notes")}</span>
                <p className="text-xs whitespace-pre-wrap leading-relaxed">{document.notes}</p>
              </div>
            )}
            <div className="flex items-center justify-between px-3 py-2 bg-muted/30">
              <span className="text-muted-foreground text-xs">{t("documentDetail.uploaded")}</span>
              <span className="text-xs text-muted-foreground">{formatDateTime(document.created_at, locale)}</span>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      <Button
        variant="outline"
        size="icon"
        className="h-8 w-8"
        onClick={() => setIsEditDialogOpen(true)}
      >
        <IconPencil className="h-3.5 w-3.5" />
        <span className="sr-only">{t("common.edit")}</span>
      </Button>
      <Button
        variant="outline"
        size="icon"
        className="h-8 w-8 text-destructive hover:text-destructive"
        onClick={() => setShowDeleteConfirm(true)}
        disabled={isDeleting}
      >
        <IconTrash className="h-3.5 w-3.5" />
        <span className="sr-only">{t("common.delete")}</span>
      </Button>

      <DocumentEditDialog
        document={document}
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
      />
      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title={t("documents.deleteTitle")}
        description={t("documents.deleteDescription")}
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={handleDelete}
        isLoading={isDeleting}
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
  const [isBatchFixing, setIsBatchFixing] = React.useState(false);

  const [batchSuggestions, setBatchSuggestions] = React.useState<LabResultSuggestion[] | null>(null);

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

  const flaggedLabResultIds = labResults.filter(r => !!r.needs_review).map(r => r.id);
  const flaggedCount = flaggedLabResultIds.length;

  const handleBatchReanalyze = async () => {
    if (flaggedCount === 0) return;
    setIsBatchFixing(true);
    try {
      const res = await requestAIFixBatch(document.id, flaggedLabResultIds);
      if (res.success && res.data?.suggestions?.length) {
        setBatchSuggestions(res.data.suggestions);
      } else if (res.success) {
        toast.info(t("documentDetail.ai.noChanges"));
      } else {
        toast.error(res.error?._form?.[0] ?? t("documentDetail.ai.batchError"));
      }
    } catch {
      toast.error(t("documentDetail.ai.batchError"));
    } finally {
      setIsBatchFixing(false);
    }
  };


  return (
    <Card className="flex flex-col overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <IconSparkles className="h-4 w-4 text-primary shrink-0" />
            <CardTitle className="text-sm truncate">{t("documentDetail.ai.title")}</CardTitle>
          </div>
          {abnormalCount > 0 && (
            <Badge variant="outline" className="text-[10px] h-5 shrink-0 border-red-500/50 text-red-600 dark:text-red-400">
              {abnormalCount} {t("documentDetail.ai.abnormal")}
            </Badge>
          )}
          {needsReviewCount > 0 && (
            <Badge variant="outline" className="text-[10px] h-5 shrink-0 border-amber-500/50 text-amber-600">
              {needsReviewCount} {t("documentDetail.ai.needsReview")}
            </Badge>
          )}
          <Badge variant="outline" className={cn("text-[10px] h-5 gap-1 shrink-0", statusConfig.className)}>
            <StatusIcon className={cn("h-3 w-3", statusConfig.iconClassName)} />
            {statusConfig.label}
          </Badge>
          {currentStatus === "processing" && progressPercent > 0 && (
            <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">{progressPercent}%{currentLayer ? ` · ${currentLayer}` : ""}</span>
          )}
          {currentStatus !== "processing" && (
            <div className="flex items-center gap-1.5 ms-auto shrink-0">
              {currentStatus === "completed" && labResults.length > 0 && flaggedCount > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={handleBatchReanalyze}
                  disabled={isBatchFixing}
                >
                  {isBatchFixing ? <IconLoader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : <IconSparkles className="me-1.5 h-3.5 w-3.5" />}
                  {isBatchFixing ? t("documentDetail.ai.fixingWithAI") : t("documentDetail.ai.reanalyzeFlagged").replace("{count}", String(flaggedCount))}
                </Button>
              )}
              {currentStatus !== "completed" && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={handleRetryProcessing}
                  disabled={isRetrying}
                >
                  {isRetrying ? <IconLoader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : <IconSparkles className="me-1.5 h-3.5 w-3.5" />}
                  {isRetrying
                    ? t("documentDetail.ai.processingBtn")
                    : currentStatus === "failed"
                      ? t("documentDetail.ai.retry")
                      : t("documentDetail.ai.process")}
                </Button>
              )}
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-4 overflow-y-auto">

        {/* Duplicate Banner */}
        {(() => {
          const jobResult = initialJob?.result as Record<string, unknown> | null;
          const dups = jobResult?.duplicates as {
            total: number; lab_results: number; medications: number;
            vital_signs: number; diagnoses: number; source_document_ids: string[];
          } | undefined;
          if (!dups || dups.total === 0) return null;
          const parts = [
            dups.lab_results > 0 && `${dups.lab_results} ${t("documentDetail.ai.tabs.lab")}`,
            dups.medications > 0 && `${dups.medications} ${t("documentDetail.ai.tabs.medications")}`,
            dups.vital_signs > 0 && `${dups.vital_signs} ${t("documentDetail.ai.tabs.vitals")}`,
            dups.diagnoses > 0 && `${dups.diagnoses} ${t("documentDetail.ai.tabs.diagnoses")}`,
          ].filter(Boolean).join(", ");
          return (
            <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 p-3">
              <div className="flex items-start gap-2">
                <IconAlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-amber-700 dark:text-amber-400">
                    {t("documentDetail.ai.duplicatesFound").replace("{count}", String(dups.total))}
                  </p>
                  {parts && (
                    <p className="text-xs text-muted-foreground mt-0.5">{parts}</p>
                  )}
                  {dups.source_document_ids?.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-1.5">
                      {dups.source_document_ids.map((docId: string) => (
                        <Link
                          key={docId}
                          href={`/dashboard/documents/${docId}`}
                          className="text-xs text-primary underline hover:no-underline"
                        >
                          {t("documentDetail.ai.viewSourceDocument")}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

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
            {/* Entity Tabs */}
            <Tabs defaultValue={defaultTab} className="w-full">
              <TabsList className="w-full">
                <TabsTrigger value="lab" className="flex-1 gap-1.5 text-xs">
                  <IconFlask className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden lg:inline truncate">{t("documentDetail.ai.labResults")}</span>
                  {labResults.length > 0 && (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px] shrink-0">
                      {labResults.length}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="medications" className="flex-1 gap-1.5 text-xs">
                  <IconPill className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden lg:inline truncate">{t("documentDetail.ai.medications")}</span>
                  {medications.length > 0 && (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px] shrink-0">
                      {medications.length}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="vitals" className="flex-1 gap-1.5 text-xs">
                  <IconHeartbeat className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden lg:inline truncate">{t("documentDetail.ai.vitalSigns")}</span>
                  {vitalSigns.length > 0 && (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px] shrink-0">
                      {vitalSigns.length}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="diagnoses" className="flex-1 gap-1.5 text-xs">
                  <IconStethoscope className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden lg:inline truncate">{t("documentDetail.ai.diagnoses")}</span>
                  {diagnoses.length > 0 && (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px] shrink-0">
                      {diagnoses.length}
                    </Badge>
                  )}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="lab" className="mt-3">
                <LabResultsTable labResults={labResults} documentId={document.id} t={t} />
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

      {/* Batch Review Dialog */}
      <BatchReviewDialog
        open={batchSuggestions !== null && batchSuggestions.length > 0}
        onOpenChange={(open) => { if (!open) setBatchSuggestions(null); }}
        suggestions={batchSuggestions ?? []}
        labResults={labResults}
        t={t}
      />
    </Card>
  );
}
