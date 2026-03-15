"use client";

import * as React from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ar, enUS } from "date-fns/locale";
import { IconActivity, IconAlertTriangle, IconChevronRight, IconSparkles } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Badge } from "@workspace/ui/components/badge";
import { useLocale } from "@/components/providers/locale-provider";
import type { LabResultWithDocument } from "@/lib/queries/health-data";

interface RecentLabResultsListProps {
  labResults: LabResultWithDocument[];
  className?: string;
}

export function RecentLabResultsList({
  labResults,
  className,
}: RecentLabResultsListProps) {
  const { t, locale } = useLocale();
  const dateLocale = locale === "ar" ? ar : enUS;

  if (labResults.length === 0) {
    return (
      <div className={cn("text-center py-8 text-muted-foreground", className)}>
        <IconActivity className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p className="text-sm">{t("healthData.noLabResults")}</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-1", className)}>
      {labResults.map((result) => {
        const href = result.document_id
          ? `/dashboard/documents/${result.document_id}`
          : "/dashboard/health-data";
        const displayValue = result.normalized_value ?? result.value;
        const displayUnit = result.normalized_value != null ? result.canonical_unit : result.unit;

        return (
          <Link
            key={result.id}
            href={href}
            className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors group"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
              <IconActivity className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h4 className="font-medium truncate text-sm" dir="auto">
                  {result.test_name}
                </h4>
                <Badge
                  variant={result.is_abnormal ? "destructive" : "secondary"}
                  className="text-xs shrink-0"
                >
                  {displayValue}{displayUnit ? ` ${displayUnit}` : ""}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5">
                {result.extraction_confidence != null && (
                  <IconSparkles className="h-3 w-3 text-primary/60 shrink-0" />
                )}
                {result.needs_review && (
                  <IconAlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                )}
                <p className="text-xs text-muted-foreground" suppressHydrationWarning>
                  {result.test_date
                    ? formatDistanceToNow(new Date(result.test_date), {
                        addSuffix: true,
                        locale: dateLocale,
                      })
                    : result.created_at
                      ? formatDistanceToNow(new Date(result.created_at), {
                          addSuffix: true,
                          locale: dateLocale,
                        })
                      : ""}
                </p>
              </div>
            </div>
            <IconChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity rtl:rotate-180" />
          </Link>
        );
      })}
    </div>
  );
}
