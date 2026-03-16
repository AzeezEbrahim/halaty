"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  IconDatabase,
  IconAlertTriangle,
  IconCheck,
  IconSparkles,
  IconLoader2,
  IconCircleCheck,
  IconPencil,
  IconX,
  IconInfoCircle,
  IconFlask,
  IconPill,
  IconHeartbeat,
  IconStethoscope,
} from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { confirmLabResult, requestAIFix, requestAIFixBatch, updateLabResult } from "@/lib/actions/lab-results";
import { BatchReviewDialog } from "@/components/documents/batch-review-dialog";
import type { LabResultSuggestion } from "@/lib/ai/client";
import type {
  ProfileLabResult,
  ProfileMedication,
  ProfileVitalSign,
  ProfileDiagnosis,
} from "@/hooks/use-health-trends";

// ─── AI Notes Translation ────────────────────────────────────────────────────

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

// ─── Review Popover ──────────────────────────────────────────────────────────

interface LabSuggestion {
  suggested_value: number | null;
  current_value: number | null;
  suggested_unit: string | null;
  current_unit: string | null;
  suggested_ref_min: number | null | undefined;
  current_ref_min: number | null;
  suggested_ref_max: number | null | undefined;
  current_ref_max: number | null;
  suggested_is_abnormal: boolean | null;
  confidence: number;
  reasoning: string | null;
}

function LabReviewPopover({ labId, documentId, aiNotes, t, onChanged }: { labId: string; documentId: string; aiNotes: string | null; t: (key: string) => string; onChanged?: () => void }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isConfirming, setIsConfirming] = React.useState(false);
  const [isFixing, setIsFixing] = React.useState(false);
  const [suggestion, setSuggestion] = React.useState<LabSuggestion | null>(null);
  const [isAccepting, setIsAccepting] = React.useState(false);

  const handleConfirm = async () => {
    setIsConfirming(true);
    try {
      const res = await confirmLabResult(labId);
      if (res.success) { toast.success(t("documentDetail.ai.confirmSuccess")); setOpen(false); onChanged?.(); }
      else toast.error(t("documentDetail.ai.confirmError"));
    } catch { toast.error(t("documentDetail.ai.confirmError")); }
    finally { setIsConfirming(false); }
  };

  const handleFixWithAI = async () => {
    setIsFixing(true); setSuggestion(null);
    try {
      const res = await requestAIFix(labId, documentId);
      if (res.success && res.data?.suggestions?.length) setSuggestion(res.data.suggestions[0] ?? null);
      else if (res.success) toast.info(t("documentDetail.ai.noChanges"));
      else toast.error(res.error?._form?.[0] ?? t("documentDetail.ai.editError"));
    } catch { toast.error(t("documentDetail.ai.editError")); }
    finally { setIsFixing(false); }
  };

  const handleAccept = async () => {
    if (!suggestion) return;
    setIsAccepting(true);
    try {
      const input: Record<string, unknown> = { needsReview: false, verifiedByUser: true, aiNotes: null };
      if (suggestion.suggested_value != null) input.value = suggestion.suggested_value;
      if (suggestion.suggested_unit != null) input.unit = suggestion.suggested_unit;
      if (suggestion.suggested_ref_min !== undefined) input.referenceMin = suggestion.suggested_ref_min;
      if (suggestion.suggested_ref_max !== undefined) input.referenceMax = suggestion.suggested_ref_max;
      if (suggestion.suggested_is_abnormal != null) input.isAbnormal = suggestion.suggested_is_abnormal;
      const res = await updateLabResult(labId, input);
      if (res.success) { toast.success(t("documentDetail.ai.editSuccess")); setOpen(false); setSuggestion(null); onChanged?.(); }
      else toast.error(t("documentDetail.ai.editError"));
    } catch { toast.error(t("documentDetail.ai.editError")); }
    finally { setIsAccepting(false); }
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
        <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-amber-500/50 text-amber-600 cursor-pointer hover:bg-amber-500/10 transition-colors">
          {t("documentDetail.ai.review")}
        </Badge>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="end">
        <div className="space-y-3">
          {aiNotes && (
            <div className="flex items-start gap-2 p-2 rounded-md bg-amber-500/10 text-sm">
              <IconAlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              <span>{translateAiNotes(aiNotes, t)}</span>
            </div>
          )}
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
              </div>
              {suggestion.confidence > 0 && <p className="text-xs text-muted-foreground">{t("documentDetail.ai.aiConfidence")}: {Math.round(suggestion.confidence * 100)}%</p>}
              <div className="flex gap-2 pt-1">
                <Button size="sm" className="flex-1 h-7 text-xs" onClick={handleAccept} disabled={isAccepting}>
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
          {!suggestion && (
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="flex-1 h-7 text-xs" onClick={handleConfirm} disabled={isConfirming}>
                {isConfirming ? <IconLoader2 className="h-3 w-3 animate-spin me-1" /> : <IconCheck className="h-3 w-3 me-1" />}
                {t("documentDetail.ai.confirm")}
              </Button>
              <Button size="sm" variant="outline" className="flex-1 h-7 text-xs" onClick={handleFixWithAI} disabled={isFixing}>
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

// ─── Main Component ──────────────────────────────────────────────────────────

export function AllEntitiesTable({
  labs,
  medications,
  vitalSigns,
  diagnoses,
  t,
  onDataChanged,
}: {
  labs: ProfileLabResult[];
  medications: ProfileMedication[];
  vitalSigns: ProfileVitalSign[];
  diagnoses: ProfileDiagnosis[];
  t: (key: string) => string;
  onDataChanged?: () => void;
}) {
  const router = useRouter();
  const total = labs.length + medications.length + vitalSigns.length + diagnoses.length;
  const abnormalCount = labs.filter((l) => l.is_abnormal).length;
  const flaggedLabs = labs.filter((l) => l.needs_review);
  const flaggedDiagnoses = diagnoses.filter((d) => d.needs_review);
  const needsReviewCount = flaggedLabs.length + flaggedDiagnoses.length;
  const [isBatchFixing, setIsBatchFixing] = React.useState(false);
  const [batchSuggestions, setBatchSuggestions] = React.useState<LabResultSuggestion[] | null>(null);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editValues, setEditValues] = React.useState({ value: "", unit: "", refMin: "", refMax: "" });
  const [isSaving, setIsSaving] = React.useState(false);

  const startEdit = (lab: ProfileLabResult) => {
    setEditingId(lab.id);
    setEditValues({
      value: String(lab.normalized_value ?? lab.value ?? ""),
      unit: lab.canonical_unit || lab.unit || "",
      refMin: lab.reference_min != null ? String(lab.reference_min) : "",
      refMax: lab.reference_max != null ? String(lab.reference_max) : "",
    });
  };

  const cancelEdit = () => { setEditingId(null); };

  const saveEdit = async () => {
    if (!editingId) return;
    setIsSaving(true);
    try {
      const input: Record<string, unknown> = {};
      if (editValues.value) input.value = Number(editValues.value);
      if (editValues.unit) input.unit = editValues.unit;
      input.referenceMin = editValues.refMin ? Number(editValues.refMin) : null;
      input.referenceMax = editValues.refMax ? Number(editValues.refMax) : null;
      const res = await updateLabResult(editingId, input);
      if (res.success) {
        toast.success(t("documentDetail.ai.editSuccess"));
        setEditingId(null);
        onDataChanged?.();
      } else {
        toast.error(t("documentDetail.ai.editError"));
      }
    } catch {
      toast.error(t("documentDetail.ai.editError"));
    } finally {
      setIsSaving(false);
    }
  };

  if (total === 0) return null;

  const goToDoc = (documentId: string, entityId?: string) => {
    const url = entityId
      ? `/dashboard/documents/${documentId}?highlight=${entityId}`
      : `/dashboard/documents/${documentId}`;
    router.push(url);
  };

  const handleBatchReanalyze = async () => {
    if (flaggedLabs.length === 0) return;
    setIsBatchFixing(true);
    try {
      // Group flagged labs by document and call batch fix per document
      const byDoc = new Map<string, string[]>();
      for (const lab of flaggedLabs) {
        const ids = byDoc.get(lab.document_id) ?? [];
        ids.push(lab.id);
        byDoc.set(lab.document_id, ids);
      }
      const allSuggestions: LabResultSuggestion[] = [];
      for (const [docId, labIds] of byDoc) {
        const res = await requestAIFixBatch(docId, labIds);
        if (res.success && res.data?.suggestions?.length) {
          allSuggestions.push(...res.data.suggestions);
        }
      }
      if (allSuggestions.length > 0) {
        setBatchSuggestions(allSuggestions);
      } else {
        toast.info(t("documentDetail.ai.noChanges"));
      }
    } catch {
      toast.error(t("documentDetail.ai.batchError"));
    } finally {
      setIsBatchFixing(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <IconDatabase className="h-4 w-4" />
          <CardTitle className="text-sm">{t("healthData.entities.title")}</CardTitle>
          <Badge variant="secondary" className="text-[10px]">{total}</Badge>
          {abnormalCount > 0 && (
            <Badge variant="outline" className="text-[10px] border-red-500/50 text-red-600 dark:text-red-400">
              {abnormalCount} {t("documentDetail.ai.abnormal")}
            </Badge>
          )}
          {needsReviewCount > 0 && (
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-600 cursor-help gap-1">
                    {needsReviewCount} {t("documentDetail.ai.needsReview")}
                    <IconInfoCircle className="h-3 w-3" />
                  </Badge>
                </TooltipTrigger>
                <TooltipContent><p className="max-w-[220px]">{t("healthData.entities.needsReviewTooltip")}</p></TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          {flaggedLabs.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs ms-auto shrink-0"
              onClick={handleBatchReanalyze}
              disabled={isBatchFixing}
            >
              {isBatchFixing ? <IconLoader2 className="sm:me-1.5 h-3.5 w-3.5 animate-spin" /> : <IconSparkles className="sm:me-1.5 h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{isBatchFixing ? t("documentDetail.ai.fixingWithAI") : t("documentDetail.ai.reanalyzeFlagged").replace("{count}", String(flaggedLabs.length))}</span>
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <Tabs defaultValue="labs">
          <div className="px-4 sm:px-6 pb-3 overflow-x-auto">
            <TabsList className="w-max sm:w-auto">
              <TabsTrigger value="labs" className="text-xs gap-1">
                <IconFlask className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("documentDetail.ai.labResults")}</span>
                <Badge variant="secondary" className="text-[9px] px-1 h-4">{labs.length}</Badge>
              </TabsTrigger>
              <TabsTrigger value="medications" className="text-xs gap-1">
                <IconPill className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("documentDetail.ai.medications")}</span>
                {medications.length > 0 && <Badge variant="secondary" className="text-[9px] px-1 h-4">{medications.length}</Badge>}
              </TabsTrigger>
              <TabsTrigger value="vitals" className="text-xs gap-1">
                <IconHeartbeat className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("documentDetail.ai.vitalSigns")}</span>
                {vitalSigns.length > 0 && <Badge variant="secondary" className="text-[9px] px-1 h-4">{vitalSigns.length}</Badge>}
              </TabsTrigger>
              <TabsTrigger value="diagnoses" className="text-xs gap-1">
                <IconStethoscope className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("documentDetail.ai.diagnoses")}</span>
                {diagnoses.length > 0 && <Badge variant="secondary" className="text-[9px] px-1 h-4">{diagnoses.length}</Badge>}
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Lab Results Tab */}
          <TabsContent value="labs" className="mt-0">
            <div className="overflow-auto max-h-[500px] [&_[data-slot=table-container]]:overflow-visible">
              <Table>
                <TableHeader className="sticky top-0 z-10">
                  <TableRow className="bg-card">
                    <TableHead className="text-[11px] w-24 bg-card">{t("healthData.entities.document")}</TableHead>
                    <TableHead className="text-[11px] w-20 bg-card">{t("documentDetail.ai.date")}</TableHead>
                    <TableHead className="text-[11px] w-[140px] bg-card">{t("healthData.entities.test")}</TableHead>
                    <TableHead className="text-[11px] w-16 text-center bg-card">{t("healthData.entities.value")}</TableHead>
                    <TableHead className="text-[11px] w-14 text-center bg-card">{t("healthData.entities.unit")}</TableHead>
                    <TableHead className="text-[11px] w-14 text-center bg-card">{t("healthData.entities.refMin")}</TableHead>
                    <TableHead className="text-[11px] w-14 text-center bg-card">{t("healthData.entities.refMax")}</TableHead>
                    <TableHead className="text-[11px] border-s-2 border-primary/20 w-[140px] bg-muted">
                      <TooltipProvider delayDuration={200}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex items-center gap-1 cursor-help">
                              {t("healthData.entities.canName")}
                              <IconInfoCircle className="h-3 w-3 text-muted-foreground" />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="bottom"><p className="max-w-[240px]">{t("healthData.entities.canNameTooltip")}</p></TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </TableHead>
                    <TableHead className="text-[11px] w-16 text-center bg-muted">{t("healthData.entities.normValue")}</TableHead>
                    <TableHead className="text-[11px] w-14 text-center bg-muted">{t("healthData.entities.normUnit")}</TableHead>
                    <TableHead className="text-[11px] w-14 text-center bg-muted">{t("healthData.entities.normRefMin")}</TableHead>
                    <TableHead className="text-[11px] border-e-2 border-primary/20 w-14 text-center bg-muted">{t("healthData.entities.normRefMax")}</TableHead>
                    <TableHead className="text-[11px] w-16 bg-card">{t("healthData.entities.status")}</TableHead>
                    <TableHead className="text-[11px] w-16 text-center bg-card">
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex items-center gap-1 cursor-help">
                              {t("healthData.entities.flags")}
                              <IconInfoCircle className="h-3 w-3 text-muted-foreground" />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent><p className="max-w-[200px]">{t("healthData.entities.flagsTooltip")}</p></TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {labs.map((lab) => {
                    const isEditing = editingId === lab.id;

                    if (isEditing) {
                      return (
                        <TableRow key={lab.id} className="bg-muted/30">
                          <TableCell className="text-xs text-muted-foreground">{lab.document_title ?? "—"}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{lab.test_date ?? lab.document_date ?? "—"}</TableCell>
                          <TableCell className="text-xs font-medium max-w-[140px] truncate" title={lab.test_name}>{lab.test_name}</TableCell>
                          <TableCell className="text-center">
                            <Input type="number" step="any" className="h-7 w-20 font-mono text-xs mx-auto" value={editValues.value} onChange={(e) => setEditValues((v) => ({ ...v, value: e.target.value }))} />
                          </TableCell>
                          <TableCell className="text-center">
                            <Input className="h-7 w-16 text-xs mx-auto" value={editValues.unit} onChange={(e) => setEditValues((v) => ({ ...v, unit: e.target.value }))} />
                          </TableCell>
                          <TableCell className="text-center">
                            <Input type="number" step="any" className="h-7 w-16 font-mono text-xs mx-auto" placeholder="—" value={editValues.refMin} onChange={(e) => setEditValues((v) => ({ ...v, refMin: e.target.value }))} />
                          </TableCell>
                          <TableCell className="text-center">
                            <Input type="number" step="any" className="h-7 w-16 font-mono text-xs mx-auto" placeholder="—" value={editValues.refMax} onChange={(e) => setEditValues((v) => ({ ...v, refMax: e.target.value }))} />
                          </TableCell>
                          <TableCell colSpan={5} className="border-s border-dashed" />
                          <TableCell className="text-xs">—</TableCell>
                          <TableCell className="text-xs text-end">
                            <div className="flex items-center justify-end gap-1">
                              <Button size="sm" className="h-6 text-[10px] px-2" onClick={saveEdit} disabled={isSaving}>
                                {isSaving ? <IconLoader2 className="h-3 w-3 animate-spin" /> : <IconCheck className="h-3 w-3 me-0.5" />}
                                {t("documentDetail.ai.save")}
                              </Button>
                              <Button size="sm" variant="ghost" className="h-6 text-[10px] px-1.5" onClick={cancelEdit}>
                                <IconX className="h-3 w-3" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    }

                    return (
                      <TableRow key={lab.id} className="cursor-pointer hover:bg-muted/50" onClick={() => goToDoc(lab.document_id, lab.id)}>
                        <TableCell className="text-xs text-muted-foreground max-w-24 truncate" title={lab.document_title ?? undefined}>{lab.document_title ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{lab.test_date ?? lab.document_date ?? "—"}</TableCell>
                        <TableCell className="text-xs font-medium max-w-[140px] truncate" title={lab.test_name}>{lab.test_name}</TableCell>
                        <TableCell className="text-xs font-mono text-center">{lab.value ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground text-center">{lab.unit ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground font-mono text-center">
                          {(lab.original_reference_min ?? (lab.normalized_value == null ? lab.reference_min : null)) ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground font-mono text-center">
                          {(lab.original_reference_max ?? (lab.normalized_value == null ? lab.reference_max : null)) ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs border-s-2 border-primary/20 max-w-[120px] bg-muted/50" title={lab.canonical_name ?? undefined}><div className="truncate">{lab.canonical_name ?? "—"}</div></TableCell>
                        <TableCell className={cn("text-xs font-mono text-center bg-muted/50", lab.normalized_value != null && String(lab.normalized_value) !== String(lab.value) && "bg-yellow-500/10 font-bold")}>
                          {lab.normalized_value ?? lab.value ?? "—"}
                        </TableCell>
                        <TableCell className={cn("text-xs text-muted-foreground text-center bg-muted/50", lab.canonical_unit && lab.unit && lab.canonical_unit.toLowerCase() !== lab.unit.toLowerCase() && "bg-yellow-500/10 font-bold text-foreground")}>
                          {lab.normalized_value != null ? (lab.canonical_unit ?? "—") : (lab.unit ?? "—")}
                        </TableCell>
                        <TableCell className={cn("text-xs text-muted-foreground font-mono text-center bg-muted/50", lab.original_reference_min != null && lab.original_reference_min !== lab.reference_min && "bg-yellow-500/10")}>
                          {lab.reference_min ?? "—"}
                        </TableCell>
                        <TableCell className={cn("text-xs text-muted-foreground font-mono text-center bg-muted/50 border-e-2 border-primary/20", lab.original_reference_max != null && lab.original_reference_max !== lab.reference_max && "bg-yellow-500/10")}>
                          {lab.reference_max ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {lab.is_abnormal ? (
                            <span className="text-xs font-medium text-red-600 dark:text-red-400">{t("healthData.abnormal")}</span>
                          ) : lab.reference_min != null || lab.reference_max != null ? (
                            <span className="text-xs font-medium text-green-600 dark:text-green-400">{t("healthData.trends.normal")}</span>
                          ) : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                        <TableCell className="text-xs text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1">
                            {lab.needs_review ? (
                              <LabReviewPopover labId={lab.id} documentId={lab.document_id} aiNotes={lab.ai_notes ?? null} t={t} onChanged={onDataChanged} />
                            ) : lab.verified_by_user ? (
                              <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-green-500/50 text-green-600">{t("documentDetail.ai.confirmed")}</Badge>
                            ) : null}
                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={(e) => { e.stopPropagation(); startEdit(lab); }}>
                              <IconPencil className="h-3 w-3" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* Medications Tab */}
          <TabsContent value="medications" className="mt-0">
            <div className="overflow-auto max-h-[500px] [&_[data-slot=table-container]]:overflow-visible">
              <Table>
                <TableHeader className="sticky top-0 z-10">
                  <TableRow className="bg-card">
                    <TableHead className="text-[11px] w-24 bg-card">{t("healthData.entities.document")}</TableHead>
                    <TableHead className="text-[11px] w-20 bg-card">{t("documentDetail.ai.date")}</TableHead>
                    <TableHead className="text-[11px] w-[180px] bg-card">{t("documentDetail.ai.medication")}</TableHead>
                    <TableHead className="text-[11px] w-20 bg-card">{t("documentDetail.ai.dosage")}</TableHead>
                    <TableHead className="text-[11px] w-20 bg-card">{t("documentDetail.ai.frequency")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {medications.map((med) => (
                    <TableRow key={med.id} className="cursor-pointer hover:bg-muted/50" onClick={() => goToDoc(med.document_id, med.id)}>
                      <TableCell className="text-xs text-muted-foreground max-w-24 truncate" title={med.document_title ?? undefined}>{med.document_title ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{med.document_date ?? "—"}</TableCell>
                      <TableCell className="text-xs font-medium">{med.name}</TableCell>
                      <TableCell className="text-xs font-mono">{med.dosage_amount && med.dosage_unit ? `${med.dosage_amount} ${med.dosage_unit}` : "—"}</TableCell>
                      <TableCell className="text-xs">{med.frequency_count && med.frequency_unit ? `${med.frequency_count}x ${med.frequency_unit}` : med.frequency_unit === "as_needed" ? "As needed" : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* Vital Signs Tab */}
          <TabsContent value="vitals" className="mt-0">
            <div className="overflow-auto max-h-[500px] [&_[data-slot=table-container]]:overflow-visible">
              <Table>
                <TableHeader className="sticky top-0 z-10">
                  <TableRow className="bg-card">
                    <TableHead className="text-[11px] w-24 bg-card">{t("healthData.entities.document")}</TableHead>
                    <TableHead className="text-[11px] w-20 bg-card">{t("documentDetail.ai.date")}</TableHead>
                    <TableHead className="text-[11px] w-[140px] bg-card">{t("documentDetail.ai.type")}</TableHead>
                    <TableHead className="text-[11px] w-20 text-center bg-card">{t("healthData.entities.value")}</TableHead>
                    <TableHead className="text-[11px] w-16 text-center bg-card">{t("healthData.entities.unit")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vitalSigns.map((vs) => (
                    <TableRow key={vs.id} className="cursor-pointer hover:bg-muted/50" onClick={() => goToDoc(vs.document_id, vs.id)}>
                      <TableCell className="text-xs text-muted-foreground max-w-24 truncate" title={vs.document_title ?? undefined}>{vs.document_title ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{vs.measurement_date ?? vs.document_date ?? "—"}</TableCell>
                      <TableCell className="text-xs font-medium capitalize">{vs.vital_type.replace(/_/g, " ")}</TableCell>
                      <TableCell className="text-xs font-mono text-center">{vs.value_secondary ? `${vs.value_primary}/${vs.value_secondary}` : String(vs.value_primary ?? "—")}</TableCell>
                      <TableCell className="text-xs text-muted-foreground text-center">{vs.unit ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* Diagnoses Tab */}
          <TabsContent value="diagnoses" className="mt-0">
            <div className="overflow-auto max-h-[500px] [&_[data-slot=table-container]]:overflow-visible">
              <Table>
                <TableHeader className="sticky top-0 z-10">
                  <TableRow className="bg-card">
                    <TableHead className="text-[11px] w-24 bg-card">{t("healthData.entities.document")}</TableHead>
                    <TableHead className="text-[11px] w-20 bg-card">{t("documentDetail.ai.date")}</TableHead>
                    <TableHead className="text-[11px] w-[200px] bg-card">{t("documentDetail.ai.diagnosis")}</TableHead>
                    <TableHead className="text-[11px] w-20 bg-card">{t("documentDetail.ai.code")}</TableHead>
                    <TableHead className="text-[11px] w-16 bg-card">{t("documentDetail.ai.codeSystem")}</TableHead>
                    <TableHead className="text-[11px] w-16 text-center bg-card">{t("healthData.entities.flags")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {diagnoses.map((dx) => (
                    <TableRow key={dx.id} className="cursor-pointer hover:bg-muted/50" onClick={() => goToDoc(dx.document_id, dx.id)}>
                      <TableCell className="text-xs text-muted-foreground max-w-24 truncate" title={dx.document_title ?? undefined}>{dx.document_title ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{dx.diagnosis_date ?? dx.document_date ?? "—"}</TableCell>
                      <TableCell className="text-xs font-medium">{dx.name}</TableCell>
                      <TableCell className="text-xs font-mono text-muted-foreground">{dx.diagnosis_code ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{dx.code_system ?? "—"}</TableCell>
                      <TableCell className="text-xs text-center">
                        {dx.needs_review && (
                          <a href={`/dashboard/documents/${dx.document_id}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                            <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-amber-500/50 text-amber-600 cursor-pointer hover:bg-amber-500/10 transition-colors">
                              {t("documentDetail.ai.review")}
                            </Badge>
                          </a>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
        <div className="px-6 py-3 border-t bg-amber-500/5">
          <p className="text-[10px] text-muted-foreground leading-relaxed flex items-center gap-1.5">
            <IconAlertTriangle className="h-3 w-3 shrink-0 text-amber-500" />
            {t("documentDetail.ai.disclaimer")}
          </p>
        </div>
      </CardContent>

      {/* Batch Review Dialog — same as document detail */}
      <BatchReviewDialog
        open={batchSuggestions !== null && batchSuggestions.length > 0}
        onOpenChange={(open) => { if (!open) { setBatchSuggestions(null); onDataChanged?.(); } }}
        suggestions={batchSuggestions ?? []}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        labResults={labs as any}
        t={t}
      />
    </Card>
  );
}
