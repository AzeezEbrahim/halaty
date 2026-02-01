"use client";

import * as React from "react";
import { IconPill } from "@tabler/icons-react";
import { EmptyState } from "@/components/empty-state";
import { ViewToggle, type ViewMode } from "@/components/view-toggle";
import { MedicationCard } from "./medication-card";
import { MedicationsDataTable } from "./medications-data-table";
import type { Medication } from "@/lib/queries/medications";

// localStorage key for view mode persistence
const VIEW_MODE_KEY = "halaty:medications:view-mode";

interface MedicationsListProps {
  medications: Medication[];
  onEdit?: (medication: Medication) => void;
  onBulkDelete?: (ids: string[]) => void;
}

export function MedicationsList({ medications, onEdit, onBulkDelete }: MedicationsListProps) {
  const [view, setView] = React.useState<ViewMode | null>(null);

  // Load view mode from localStorage on mount - default to "list" (table view)
  React.useEffect(() => {
    const stored = localStorage.getItem(VIEW_MODE_KEY);
    if (stored === "list" || stored === "grid") {
      setView(stored);
    } else {
      setView("list"); // Default to list/table view
    }
  }, []);

  // Handle view change with persistence
  const handleViewChange = React.useCallback((mode: ViewMode) => {
    setView(mode);
    localStorage.setItem(VIEW_MODE_KEY, mode);
  }, []);

  // Empty state check comes first (doesn't depend on view mode)
  if (medications.length === 0) {
    return (
      <EmptyState
        icon={<IconPill className="h-12 w-12" />}
        title="No medications"
        description="Add your first medication to start tracking. You can add dosage, frequency, and even upload a photo."
      />
    );
  }

  // Don't render list until we've loaded the view preference to prevent flash
  if (view === null) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {medications.length} medication{medications.length !== 1 ? "s" : ""}
        </p>
        <ViewToggle view={view} onViewChange={handleViewChange} />
      </div>

      {/* Medications Grid/Table */}
      {view === "list" ? (
        <MedicationsDataTable
          medications={medications}
          onEdit={onEdit}
          onBulkDelete={onBulkDelete}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {medications.map((medication) => (
            <MedicationCard
              key={medication.id}
              medication={medication}
              variant="grid"
              onEdit={onEdit}
            />
          ))}
        </div>
      )}
    </div>
  );
}
