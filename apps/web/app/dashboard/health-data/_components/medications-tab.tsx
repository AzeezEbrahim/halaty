"use client";

import Link from "next/link";
import { IconPill, IconSparkles, IconChevronRight } from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import type { Tables } from "@workspace/supabase/types";
import { EmptyState } from "./empty-state";

type Medication = Tables<"medications">;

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

export function MedicationsTab({
  medications,
  t,
}: {
  medications: Medication[];
  t: (key: string) => string;
}) {
  return (
    <ScrollArea className="h-[500px]">
      {medications.length === 0 ? (
        <EmptyState
          message={t("healthData.medications.empty")}
          description={t("healthData.medications.emptyDesc")}
          icon={<IconPill className="h-10 w-10 mx-auto mb-3 opacity-50" />}
        />
      ) : (
        <div className="space-y-2">
          {medications.map((med) => (
            <div key={med.id} className="flex items-center gap-3 p-3 rounded-lg border">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary shrink-0">
                <IconPill className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium truncate">{med.name}</p>
                  {med.ai_suggested && !med.user_confirmed && (
                    <Badge variant="outline" className="text-[10px] h-5 gap-1 shrink-0">
                      <IconSparkles className="h-2.5 w-2.5" />
                      {t("healthData.medications.aiSuggested")}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                  {med.dosage_amount && (
                    <span>{med.dosage_amount} {med.dosage_unit}</span>
                  )}
                  {med.frequency_unit && (
                    <>
                      <span className="text-muted-foreground/50">·</span>
                      <span className="capitalize">{formatFrequency(med.frequency_unit, med.frequency_count)}</span>
                    </>
                  )}
                </div>
              </div>
              {med.source_document_id && (
                <Link href={`/dashboard/documents/${med.source_document_id}`}>
                  <IconChevronRight className="h-4 w-4 text-muted-foreground shrink-0 rtl:rotate-180" />
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </ScrollArea>
  );
}
