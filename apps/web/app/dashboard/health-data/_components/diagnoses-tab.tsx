"use client";

import Link from "next/link";
import { IconStethoscope, IconChevronRight } from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { cn } from "@workspace/ui/lib/utils";
import type { DiagnosisWithDocument } from "@/lib/queries/health-data";
import { ConfidenceBadge } from "./lab-result-item";
import { EmptyState } from "./empty-state";

function formatDate(dateString: string | null, locale: string = "en", noDateText: string = "No date"): string {
  if (!dateString) return noDateText;
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function DiagnosesTab({
  diagnoses,
  t,
  locale,
}: {
  diagnoses: DiagnosisWithDocument[];
  t: (key: string) => string;
  locale: string;
}) {
  return (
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
  );
}
