"use client";

import * as React from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { IconCamera, IconChevronRight } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Badge } from "@workspace/ui/components/badge";
import type { ImagingStudy } from "@/lib/queries/imaging";

interface RecentImagingListProps {
  studies: ImagingStudy[];
  className?: string;
}

export function RecentImagingList({
  studies,
  className,
}: RecentImagingListProps) {
  if (studies.length === 0) {
    return (
      <div className={cn("text-center py-8 text-muted-foreground", className)}>
        <IconCamera className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p className="text-sm">No imaging studies yet</p>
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
            <IconCamera className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h4 className="font-medium truncate text-sm">
                {study.title || study.body_part || "Imaging Study"}
              </h4>
              {study.modality && (
                <Badge variant="secondary" className="text-xs shrink-0">
                  {study.modality}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {study.image_count} image{study.image_count !== 1 ? "s" : ""} •
              {formatDistanceToNow(new Date(study.created_at), { addSuffix: true })}
            </p>
          </div>
          <IconChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </Link>
      ))}
    </div>
  );
}
