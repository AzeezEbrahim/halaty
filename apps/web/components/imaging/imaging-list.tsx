"use client";

import * as React from "react";
import { IconRadioactive } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { ImagingCard } from "@/components/imaging/imaging-card";
import { ImagingDataTable } from "@/components/imaging/imaging-data-table";
import { EmptyState } from "@/components/empty-state";
import type { ViewMode } from "@/components/view-toggle";
import type { ImagingStudy } from "@/lib/queries/imaging";
import { useLocale } from "@/components/providers/locale-provider";

export interface ImagingGridViewSettings {
  showModality: boolean;
  showDate: boolean;
  showBodyPart: boolean;
  showImageCount: boolean;
}

export const defaultImagingGridViewSettings: ImagingGridViewSettings = {
  showModality: true,
  showDate: true,
  showBodyPart: true,
  showImageCount: true,
};

interface ImagingListProps {
  studies: ImagingStudy[];
  viewMode: ViewMode;
  gridSettings: ImagingGridViewSettings;
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  onUpload?: () => void;
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  className?: string;
}

export function ImagingList({
  studies,
  viewMode,
  gridSettings,
  onDelete,
  onBulkDelete,
  onUpload,
  selectedIds: controlledSelectedIds,
  onSelectionChange,
  className,
}: ImagingListProps) {
  const { t } = useLocale();

  // Use controlled state if provided, otherwise local state
  const [localSelectedIds, setLocalSelectedIds] = React.useState<Set<string>>(new Set());
  const selectedIds = controlledSelectedIds ?? localSelectedIds;
  const setSelectedIds = onSelectionChange ?? setLocalSelectedIds;

  // Clear selection when view mode changes (only for local state)
  React.useEffect(() => {
    if (!controlledSelectedIds) {
      setLocalSelectedIds(new Set());
    }
  }, [viewMode, controlledSelectedIds]);

  // Grid selection handler
  const handleSelectItem = React.useCallback((id: string, checked: boolean) => {
    const next = new Set(selectedIds);
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    setSelectedIds(next);
  }, [selectedIds, setSelectedIds]);

  // Empty state check comes first
  if (studies.length === 0) {
    return (
      <EmptyState
        icon={<IconRadioactive className="h-12 w-12" />}
        title={t("imaging.noStudies")}
        description={t("imaging.emptyDescription")}
        action={
          onUpload
            ? {
                label: t("imaging.upload"),
                onClick: onUpload,
              }
            : undefined
        }
        className={className}
      />
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      {/* Content */}
      {viewMode === "list" ? (
        <ImagingDataTable
          studies={studies}
          onDelete={onDelete}
          onBulkDelete={onBulkDelete}
          selectedIds={Array.from(selectedIds)}
          onSelectionChange={(ids) => setSelectedIds(new Set(ids))}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {studies.map((study) => (
            <ImagingCard
              key={study.id}
              study={study}
              viewMode="grid"
              settings={gridSettings}
              isSelected={selectedIds.has(study.id)}
              onSelect={(checked) => handleSelectItem(study.id, checked)}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
