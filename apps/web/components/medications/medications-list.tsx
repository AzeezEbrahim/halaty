"use client";

import * as React from "react";
import { IconPill } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { EmptyState } from "@/components/empty-state";
import { useLocale } from "@/components/providers/locale-provider";
import { MedicationCard } from "./medication-card";
import { MedicationsDataTable } from "./medications-data-table";
import type { ViewMode } from "@/components/view-toggle";
import type { Medication } from "@/lib/queries/medications";

interface MedicationsListProps {
  medications: Medication[];
  viewMode: ViewMode;
  onEdit?: (medication: Medication) => void;
  onBulkDelete?: (ids: string[]) => void;
  onAddNew?: () => void;
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  className?: string;
}

export function MedicationsList({
  medications,
  viewMode,
  onEdit,
  onBulkDelete,
  onAddNew,
  selectedIds: controlledSelectedIds,
  onSelectionChange,
  className,
}: MedicationsListProps) {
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
  if (medications.length === 0) {
    return (
      <EmptyState
        icon={<IconPill className="h-12 w-12" />}
        title={t("medications.noMedications")}
        description={t("medications.emptyDescription")}
        action={
          onAddNew
            ? {
                label: t("medications.add"),
                onClick: onAddNew,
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
        <MedicationsDataTable
          medications={medications}
          onEdit={onEdit}
          onBulkDelete={onBulkDelete}
          selectedIds={Array.from(selectedIds)}
          onSelectionChange={(ids) => setSelectedIds(new Set(ids))}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {medications.map((medication) => (
            <MedicationCard
              key={medication.id}
              medication={medication}
              variant="grid"
              isSelected={selectedIds.has(medication.id)}
              onSelect={(checked) => handleSelectItem(medication.id, checked)}
              onEdit={onEdit}
            />
          ))}
        </div>
      )}
    </div>
  );
}
