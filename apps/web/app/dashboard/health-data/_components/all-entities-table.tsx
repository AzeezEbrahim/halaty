"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  IconEyeCheck,
  IconDatabase,
  IconAlertTriangle,
  IconCheck,
  IconSparkles,
  IconLoader2,
  IconCircleCheck,
} from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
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
import { cn } from "@workspace/ui/lib/utils";
import { confirmLabResult, requestAIFix, updateLabResult } from "@/lib/actions/lab-results";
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

interface LabReviewPopoverProps {
  labId: string;
  documentId: string;
  aiNotes: string | null;
  t: (key: string) => string;
}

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

function LabReviewPopover({ labId, documentId, aiNotes, t }: LabReviewPopoverProps) {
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
      if (res.success) {
        toast.success(t("documentDetail.ai.confirmSuccess"));
        setOpen(false);
        router.refresh();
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
      const res = await requestAIFix(labId, documentId);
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
      const res = await updateLabResult(labId, input);
      if (res.success) {
        toast.success(t("documentDetail.ai.editSuccess"));
        setOpen(false);
        setSuggestion(null);
        router.refresh();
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
              {suggestion.confidence > 0 && (
                <p className="text-xs text-muted-foreground">{t("documentDetail.ai.aiConfidence")}: {Math.round(suggestion.confidence * 100)}%</p>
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

export function AllEntitiesTable({
  labs,
  medications,
  vitalSigns,
  diagnoses,
  t,
}: {
  labs: ProfileLabResult[];
  medications: ProfileMedication[];
  vitalSigns: ProfileVitalSign[];
  diagnoses: ProfileDiagnosis[];
  t: (key: string) => string;
}) {
  // Group all entities by document_id
  const entitiesByDocument = React.useMemo(() => {
    const docMap = new Map<string, {
      document_id: string;
      document_title: string;
      labs: ProfileLabResult[];
      medications: ProfileMedication[];
      vitalSigns: ProfileVitalSign[];
      diagnoses: ProfileDiagnosis[];
    }>();

    for (const lab of labs) {
      const docId = lab.document_id;
      if (!docMap.has(docId)) {
        docMap.set(docId, { document_id: docId, document_title: lab.document_title ?? "Unknown", labs: [], medications: [], vitalSigns: [], diagnoses: [] });
      }
      docMap.get(docId)!.labs.push(lab);
    }

    for (const med of medications) {
      const docId = med.document_id;
      if (!docMap.has(docId)) {
        docMap.set(docId, { document_id: docId, document_title: med.document_title ?? "Unknown", labs: [], medications: [], vitalSigns: [], diagnoses: [] });
      }
      docMap.get(docId)!.medications.push(med);
    }

    for (const vs of vitalSigns) {
      const docId = vs.document_id;
      if (!docMap.has(docId)) {
        docMap.set(docId, { document_id: docId, document_title: vs.document_title ?? "Unknown", labs: [], medications: [], vitalSigns: [], diagnoses: [] });
      }
      docMap.get(docId)!.vitalSigns.push(vs);
    }

    for (const dx of diagnoses) {
      const docId = dx.document_id;
      if (!docMap.has(docId)) {
        docMap.set(docId, { document_id: docId, document_title: dx.document_title ?? "Unknown", labs: [], medications: [], vitalSigns: [], diagnoses: [] });
      }
      docMap.get(docId)!.diagnoses.push(dx);
    }

    return Array.from(docMap.values()).sort((a, b) => a.document_title.localeCompare(b.document_title));
  }, [labs, medications, vitalSigns, diagnoses]);

  const total = labs.length + medications.length + vitalSigns.length + diagnoses.length;
  const abnormalCount = labs.filter((l) => l.is_abnormal).length;
  const needsReviewCount = labs.filter((l) => l.needs_review).length + diagnoses.filter((d) => d.needs_review).length;

  if (total === 0) {
    return null;
  }

  const handleOpenDoc = (e: React.MouseEvent, documentId: string) => {
    e.stopPropagation();
    e.preventDefault();
    window.open(`/dashboard/documents/${documentId}`, "_blank");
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
            <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-600">
              {needsReviewCount} {t("documentDetail.ai.needsReview")}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-auto max-h-[500px] [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader className="sticky top-0 z-10">
              <TableRow className="bg-card">
                <TableHead className="text-[11px] w-8 bg-card" />
                <TableHead className="text-[11px] w-24 bg-card">{t("healthData.entities.document")}</TableHead>
                <TableHead className="text-[11px] w-10 bg-card">{t("healthData.entities.type")}</TableHead>
                <TableHead className="text-[11px] w-[140px] bg-card">{t("healthData.entities.test")}</TableHead>
                <TableHead className="text-[11px] w-16 bg-card">{t("healthData.entities.value")}</TableHead>
                <TableHead className="text-[11px] w-14 bg-card">{t("healthData.entities.unit")}</TableHead>
                <TableHead className="text-[11px] w-14 bg-card">{t("healthData.entities.refMin")}</TableHead>
                <TableHead className="text-[11px] w-14 bg-card">{t("healthData.entities.refMax")}</TableHead>
                <TableHead className="text-[11px] border-s border-dashed w-[140px] bg-card">{t("healthData.entities.canName")}</TableHead>
                <TableHead className="text-[11px] border-s-2 border-dashed border-yellow-500/40 w-16 bg-card">{t("healthData.entities.normValue")}</TableHead>
                <TableHead className="text-[11px] border-s border-dashed border-yellow-500/40 w-14 bg-card">{t("healthData.entities.normUnit")}</TableHead>
                <TableHead className="text-[11px] border-s border-dashed border-yellow-500/40 w-14 bg-card">{t("healthData.entities.normRefMin")}</TableHead>
                <TableHead className="text-[11px] border-s border-dashed border-yellow-500/40 border-e-2 w-14 bg-card">{t("healthData.entities.normRefMax")}</TableHead>
                <TableHead className="text-[11px] w-16 bg-card">{t("healthData.entities.status")}</TableHead>
                <TableHead className="text-[11px] w-16 text-end bg-card">{t("healthData.entities.flags")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entitiesByDocument.map((doc) => (
                <React.Fragment key={doc.document_id}>
                  {/* Labs */}
                  {doc.labs.map((lab) => (
                    <TableRow key={lab.id} className="cursor-pointer hover:bg-muted/50">
                      <TableCell className="text-xs">
                        <button
                          type="button"
                          onClick={(e) => handleOpenDoc(e, lab.document_id)}
                          className="text-muted-foreground hover:text-foreground"
                          title="Open document"
                        >
                          <IconEyeCheck className="h-4 w-4" />
                        </button>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[120px] truncate" title={doc.document_title}>
                        {doc.document_title}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-[9px] px-1">Lab</Badge>
                      </TableCell>
                      <TableCell className="text-xs font-medium">{lab.test_name}</TableCell>
                      <TableCell className="text-xs font-mono text-center">{lab.value ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground text-center">{lab.unit ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground font-mono text-center">
                        {(lab.original_reference_min ?? (lab.normalized_value == null ? lab.reference_min : null)) ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground font-mono text-center">
                        {(lab.original_reference_max ?? (lab.normalized_value == null ? lab.reference_max : null)) ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs border-s border-dashed max-w-[120px]" title={lab.canonical_name ?? undefined}>
                        <div className="truncate">{lab.canonical_name ?? "—"}</div>
                      </TableCell>
                      <TableCell className={cn("text-xs font-mono text-center", lab.normalized_value != null && String(lab.normalized_value) !== String(lab.value) ? "border border-dashed border-yellow-500/40 bg-yellow-500/5" : lab.normalized_value == null && "text-muted-foreground italic")}>
                        {lab.normalized_value ?? lab.value ?? "—"}
                      </TableCell>
                      <TableCell className={cn("text-xs text-muted-foreground text-center", lab.canonical_unit && lab.unit && lab.canonical_unit.toLowerCase() !== lab.unit.toLowerCase() ? "border border-dashed border-yellow-500/40 bg-yellow-500/5" : lab.normalized_value == null && "italic")}>
                        {lab.normalized_value != null ? (lab.canonical_unit ?? "—") : (lab.unit ?? "—")}
                      </TableCell>
                      <TableCell className={cn("text-xs text-muted-foreground font-mono text-center", lab.original_reference_min != null && lab.original_reference_min !== lab.reference_min ? "border border-dashed border-yellow-500/40 bg-yellow-500/5" : "")}>
                        {lab.reference_min ?? "—"}
                      </TableCell>
                      <TableCell className={cn("text-xs text-muted-foreground font-mono text-center", lab.original_reference_max != null && lab.original_reference_max !== lab.reference_max ? "border border-dashed border-yellow-500/40 bg-yellow-500/5" : "")}>
                        {lab.reference_max ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {lab.is_abnormal ? (
                          <span className="text-xs font-medium text-red-600 dark:text-red-400">{t("healthData.abnormal")}</span>
                        ) : lab.reference_min != null || lab.reference_max != null ? (
                          <span className="text-xs font-medium text-green-600 dark:text-green-400">{t("healthData.trends.normal")}</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-end" onClick={(e) => e.stopPropagation()}>
                        {lab.needs_review ? (
                          <LabReviewPopover
                            labId={lab.id}
                            documentId={lab.document_id}
                            aiNotes={lab.ai_notes ?? null}
                            t={t}
                          />
                        ) : lab.verified_by_user ? (
                          <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-green-500/50 text-green-600">
                            {t("documentDetail.ai.confirmed")}
                          </Badge>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                  {/* Medications */}
                  {doc.medications.map((med) => (
                    <TableRow key={med.id} className="cursor-pointer hover:bg-muted/50">
                      <TableCell className="text-xs">
                        <button type="button" onClick={(e) => handleOpenDoc(e, med.document_id)} className="text-muted-foreground hover:text-foreground" title="Open document">
                          <IconEyeCheck className="h-4 w-4" />
                        </button>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[120px] truncate" title={doc.document_title}>
                        {doc.document_title}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-[9px] px-1 border-blue-500/50 text-blue-600">Med</Badge>
                      </TableCell>
                      <TableCell className="text-xs font-medium">{med.name}</TableCell>
                      <TableCell className="text-xs font-mono" colSpan={3}>
                        {med.dosage_amount && med.dosage_unit ? `${med.dosage_amount} ${med.dosage_unit}` : "—"}
                        {med.frequency_count && med.frequency_unit && ` (${med.frequency_count}x ${med.frequency_unit})`}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">—</TableCell>
                      <TableCell className="text-xs border-s border-dashed">{med.canonical_name ?? "—"}</TableCell>
                      <TableCell className="text-xs border-s-2 border-dashed border-yellow-500/40" colSpan={4}>—</TableCell>
                      <TableCell className="text-xs">—</TableCell>
                      <TableCell className="text-xs text-end">—</TableCell>
                    </TableRow>
                  ))}
                  {/* Vital Signs */}
                  {doc.vitalSigns.map((vs) => (
                    <TableRow key={vs.id} className="cursor-pointer hover:bg-muted/50">
                      <TableCell className="text-xs">
                        <button type="button" onClick={(e) => handleOpenDoc(e, vs.document_id)} className="text-muted-foreground hover:text-foreground" title="Open document">
                          <IconEyeCheck className="h-4 w-4" />
                        </button>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[120px] truncate" title={doc.document_title}>
                        {doc.document_title}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-[9px] px-1 border-green-500/50 text-green-600">Vital</Badge>
                      </TableCell>
                      <TableCell className="text-xs font-medium">{vs.vital_type}</TableCell>
                      <TableCell className="text-xs font-mono">
                        {vs.value_secondary ? `${vs.value_primary}/${vs.value_secondary}` : String(vs.value_primary ?? "—")}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{vs.unit ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">—</TableCell>
                      <TableCell className="text-xs text-muted-foreground">—</TableCell>
                      <TableCell className="text-xs border-s border-dashed">—</TableCell>
                      <TableCell className="text-xs border-s-2 border-dashed border-yellow-500/40" colSpan={4}>—</TableCell>
                      <TableCell className="text-xs">—</TableCell>
                      <TableCell className="text-xs text-end">—</TableCell>
                    </TableRow>
                  ))}
                  {/* Diagnoses */}
                  {doc.diagnoses.map((dx) => (
                    <TableRow key={dx.id} className="cursor-pointer hover:bg-muted/50">
                      <TableCell className="text-xs">
                        <button type="button" onClick={(e) => handleOpenDoc(e, dx.document_id)} className="text-muted-foreground hover:text-foreground" title="Open document">
                          <IconEyeCheck className="h-4 w-4" />
                        </button>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[120px] truncate" title={doc.document_title}>
                        {doc.document_title}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-[9px] px-1 border-purple-500/50 text-purple-600">Dx</Badge>
                      </TableCell>
                      <TableCell className="text-xs font-medium">{dx.name}</TableCell>
                      <TableCell className="text-xs font-mono text-muted-foreground" colSpan={3}>
                        {dx.diagnosis_code ?? "—"}
                        {dx.code_system && <span className="text-[9px] ms-1">({dx.code_system})</span>}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">—</TableCell>
                      <TableCell className="text-xs border-s border-dashed">—</TableCell>
                      <TableCell className="text-xs border-s-2 border-dashed border-yellow-500/40" colSpan={4}>—</TableCell>
                      <TableCell className="text-xs">—</TableCell>
                      <TableCell className="text-xs text-end">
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
                </React.Fragment>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
