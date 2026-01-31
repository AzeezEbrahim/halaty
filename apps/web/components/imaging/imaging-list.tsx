"use client";

import * as React from "react";
import { IconRadar } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { ImagingCard } from "@/components/imaging/imaging-card";
import { EmptyState } from "@/components/empty-state";
import { ViewToggle, type ViewMode } from "@/components/view-toggle";
import type { ImagingStudy } from "@/lib/queries/imaging";

interface ImagingListProps {
  studies: ImagingStudy[];
  onDelete?: (id: string) => void;
  onUpload?: () => void;
  className?: string;
}

export function ImagingList({
  studies,
  onDelete,
  onUpload,
  className,
}: ImagingListProps) {
  const [viewMode, setViewMode] = React.useState<ViewMode>("grid");

  if (studies.length === 0) {
    return (
      <EmptyState
        icon={<IconRadar className="h-12 w-12" />}
        title="No imaging studies yet"
        description="Upload your first DICOM imaging study to get started."
        action={
          onUpload
            ? {
                label: "Upload Imaging",
                onClick: onUpload,
              }
            : undefined
        }
        className={className}
      />
    );
  }

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {studies.length} stud{studies.length !== 1 ? "ies" : "y"}
        </p>
        <ViewToggle view={viewMode} onViewChange={setViewMode} />
      </div>

      {viewMode === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {studies.map((study) => (
            <ImagingCard
              key={study.id}
              study={study}
              viewMode="grid"
              onDelete={onDelete}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {studies.map((study) => (
            <ImagingCard
              key={study.id}
              study={study}
              viewMode="list"
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
