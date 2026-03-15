"use client";

import * as React from "react";
import { IconEyeCheck, IconDatabase } from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { cn } from "@workspace/ui/lib/utils";
import type {
  ProfileLabResult,
  ProfileMedication,
  ProfileVitalSign,
  ProfileDiagnosis,
} from "@/hooks/use-health-trends";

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
                <TableHead className="text-[11px] w-16 bg-card">{t("healthData.entities.rawValue")}</TableHead>
                <TableHead className="text-[11px] w-14 bg-card">{t("healthData.entities.rawUnit")}</TableHead>
                <TableHead className="text-[11px] w-16 bg-card">{t("healthData.entities.rawRef")}</TableHead>
                <TableHead className="text-[11px] border-s border-dashed w-[140px] bg-card">{t("healthData.entities.canName")}</TableHead>
                <TableHead className="text-[11px] border-s-2 border-dashed border-yellow-500/40 w-16 bg-card">{t("healthData.entities.normValue")}</TableHead>
                <TableHead className="text-[11px] border-s border-dashed border-yellow-500/40 w-14 bg-card">{t("healthData.entities.normUnit")}</TableHead>
                <TableHead className="text-[11px] border-s border-dashed border-yellow-500/40 border-e-2 w-16 bg-card">{t("healthData.entities.normRef")}</TableHead>
                <TableHead className="text-[11px] w-16 bg-card">{t("healthData.trends.status")}</TableHead>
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
                      <TableCell className="text-xs font-mono">{lab.value ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{lab.unit ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground font-mono">
                        {(() => {
                          const rMin = lab.original_reference_min ?? (lab.normalized_value == null ? lab.reference_min : null);
                          const rMax = lab.original_reference_max ?? (lab.normalized_value == null ? lab.reference_max : null);
                          if (rMin != null && rMax != null) return `${rMin}–${rMax}`;
                          if (rMax != null) return `< ${rMax}`;
                          if (rMin != null) return `> ${rMin}`;
                          return "—";
                        })()}
                      </TableCell>
                      <TableCell className="text-xs border-s border-dashed max-w-[120px]" title={lab.canonical_name ?? undefined}>
                        <div className="truncate">{lab.canonical_name ?? "—"}</div>
                      </TableCell>
                      <TableCell className={cn("text-xs font-mono", lab.normalized_value != null && String(lab.normalized_value) !== String(lab.value) ? "border border-dashed border-yellow-500/40 bg-yellow-500/5" : lab.normalized_value == null && "text-muted-foreground italic")}>
                        {lab.normalized_value ?? lab.value ?? "—"}
                      </TableCell>
                      <TableCell className={cn("text-xs text-muted-foreground", lab.canonical_unit && lab.unit && lab.canonical_unit.toLowerCase() !== lab.unit.toLowerCase() ? "border border-dashed border-yellow-500/40 bg-yellow-500/5" : lab.normalized_value == null && "italic")}>
                        {lab.normalized_value != null ? (lab.canonical_unit ?? "—") : (lab.unit ?? "—")}
                      </TableCell>
                      <TableCell className={cn("text-xs text-muted-foreground font-mono", lab.original_reference_min != null && lab.original_reference_min !== lab.reference_min ? "border border-dashed border-yellow-500/40 bg-yellow-500/5" : "")}>
                        {lab.reference_min != null || lab.reference_max != null
                          ? (lab.reference_min != null && lab.reference_max != null
                            ? `${lab.reference_min}–${lab.reference_max}`
                            : lab.reference_max != null ? `< ${lab.reference_max}` : `> ${lab.reference_min}`)
                          : "—"}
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
                      <TableCell className="text-xs text-end">
                        {lab.needs_review && (
                          <a
                            href={`/dashboard/documents/${lab.document_id}?highlight=${lab.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-amber-500/50 text-amber-600 cursor-pointer hover:bg-amber-500/10 transition-colors">
                              {t("documentDetail.ai.review")}
                            </Badge>
                          </a>
                        )}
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
                      <TableCell className="text-xs font-mono" colSpan={2}>
                        {med.dosage_amount && med.dosage_unit ? `${med.dosage_amount} ${med.dosage_unit}` : "—"}
                        {med.frequency_count && med.frequency_unit && ` (${med.frequency_count}x ${med.frequency_unit})`}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">—</TableCell>
                      <TableCell className="text-xs border-s border-dashed">{med.canonical_name ?? "—"}</TableCell>
                      <TableCell className="text-xs border-s-2 border-dashed border-yellow-500/40" colSpan={3}>—</TableCell>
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
                      <TableCell className="text-xs border-s border-dashed">—</TableCell>
                      <TableCell className="text-xs border-s-2 border-dashed border-yellow-500/40" colSpan={3}>—</TableCell>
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
                      <TableCell className="text-xs font-mono text-muted-foreground" colSpan={2}>
                        {dx.diagnosis_code ?? "—"}
                        {dx.code_system && <span className="text-[9px] ms-1">({dx.code_system})</span>}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">—</TableCell>
                      <TableCell className="text-xs border-s border-dashed">—</TableCell>
                      <TableCell className="text-xs border-s-2 border-dashed border-yellow-500/40" colSpan={3}>—</TableCell>
                      <TableCell className="text-xs">—</TableCell>
                      <TableCell className="text-xs text-end">
                        {dx.needs_review && (
                          <a
                            href={`/dashboard/documents/${dx.document_id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                          >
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
