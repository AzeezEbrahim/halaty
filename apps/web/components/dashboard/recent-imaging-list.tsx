"use client";

import * as React from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ar, enUS } from "date-fns/locale";
import { IconRadioactive, IconChevronRight } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Badge } from "@workspace/ui/components/badge";
import { useLocale } from "@/components/providers/locale-provider";
import type { ImagingStudy } from "@/lib/queries/imaging";

interface RecentImagingListProps {
  studies: ImagingStudy[];
  className?: string;
}

export function RecentImagingList({
  studies,
  className,
}: RecentImagingListProps) {
  const { t, locale } = useLocale();
  const dateLocale = locale === "ar" ? ar : enUS;

  if (studies.length === 0) {
    return (
      <div className={cn("text-center py-8 text-muted-foreground", className)}>
        <IconRadioactive className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p className="text-sm">{t("imaging.noStudies")}</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-1", className)}>
      {studies.map((study) => (
        <Link
          key={study.id}
          href={`/dashboard/imaging/${study.id}`}
          className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors group"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <IconRadioactive className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h4 className="font-medium truncate text-sm" dir="auto">
                {study.title || study.body_part || t("imaging.title")}
              </h4>
              {study.modality && (
                <Badge variant="secondary" className="text-xs shrink-0">
                  {study.modality}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground" suppressHydrationWarning>
              {study.image_count} {study.image_count !== 1 ? t("imaging.images") : t("imaging.image")} •{" "}
              {formatDistanceToNow(new Date(study.created_at), { addSuffix: true, locale: dateLocale })}
            </p>
          </div>
          <IconChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity rtl:rotate-180" />
        </Link>
      ))}
    </div>
  );
}
