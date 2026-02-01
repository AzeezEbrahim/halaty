"use client";

import * as React from "react";
import { IconRadar } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { ImagingCard } from "@/components/imaging/imaging-card";
import { ImagingDataTable } from "@/components/imaging/imaging-data-table";
import { EmptyState } from "@/components/empty-state";
import { ViewToggle, type ViewMode } from "@/components/view-toggle";
import type { ImagingStudy } from "@/lib/queries/imaging";

// localStorage key for view mode persistence
const VIEW_MODE_KEY = "halaty:imaging:view-mode";

interface ImagingListProps {
  studies: ImagingStudy[];
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  onUpload?: () => void;
  className?: string;
}

export function ImagingList({
  studies,
  onDelete,
  onBulkDelete,
  onUpload,
  className,
}: ImagingListProps) {
  const [viewMode, setViewMode] = React.useState<ViewMode | null>(null);

  // Load view mode from localStorage on mount - default to "list" (table view)
  React.useEffect(() => {
    const stored = localStorage.getItem(VIEW_MODE_KEY);
    if (stored === "list" || stored === "grid") {
      setViewMode(stored);
    } else {
      setViewMode("list"); // Default to list/table view
    }
  }, []);

  // Handle view change with persistence
  const handleViewChange = React.useCallback((mode: ViewMode) => {
    setViewMode(mode);
    localStorage.setItem(VIEW_MODE_KEY, mode);
  }, []);

  // Empty state check comes first (doesn't depend on view mode)
  if (studies.length === 0) {
    return (
      <EmptyState
        icon={<IconRadar className="h-12 w-12" />}
        title="No imaging scans yet"
        description="Upload your first DICOM imaging scan to get started."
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

  // Don't render list until we've loaded the view preference to prevent flash
  if (viewMode === null) {
    return null;
  }

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {studies.length} scan{studies.length !== 1 ? "s" : ""}
        </p>
        <ViewToggle view={viewMode} onViewChange={handleViewChange} />
      </div>

      {viewMode === "list" ? (
        <ImagingDataTable
          studies={studies}
          onDelete={onDelete}
          onBulkDelete={onBulkDelete}
        />
      ) : (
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
      )}
    </div>
  );
}
