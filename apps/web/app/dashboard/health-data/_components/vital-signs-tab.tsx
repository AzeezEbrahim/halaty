"use client";

import { IconHeart } from "@tabler/icons-react";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import type { VitalSign } from "@/lib/queries/health-data";
import { EmptyState } from "./empty-state";

function formatDate(dateString: string | null, locale: string = "en", noDateText: string = "No date"): string {
  if (!dateString) return noDateText;
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function VitalSignsTab({
  vitalSigns,
  t,
  locale,
}: {
  vitalSigns: VitalSign[];
  t: (key: string) => string;
  locale: string;
}) {
  return (
    <ScrollArea className="h-[500px]">
      {vitalSigns.length === 0 ? (
        <EmptyState
          message={t("healthData.vitals.noVitals")}
          description={t("healthData.vitals.noVitalsDesc")}
          icon={<IconHeart className="h-10 w-10 mx-auto mb-3 opacity-50" />}
        />
      ) : (
        <div className="space-y-2">
          {vitalSigns.map((vital) => (
            <div
              key={vital.id}
              className="flex items-center justify-between p-3 rounded-lg border"
            >
              <div>
                <p className="text-sm font-medium capitalize">
                  {vital.vital_type.replace(/_/g, " ")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(vital.measurement_date, locale, t("healthData.noDate"))}
                </p>
              </div>
              <div className="text-end">
                <p className="text-sm font-medium">
                  {vital.value_primary}
                  {vital.value_secondary && `/${vital.value_secondary}`}
                </p>
                <p className="text-xs text-muted-foreground">{vital.unit}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </ScrollArea>
  );
}
