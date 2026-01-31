"use client";

import * as React from "react";
import { IconPill } from "@tabler/icons-react";
import { EmptyState } from "@/components/empty-state";
import { ViewToggle } from "@/components/view-toggle";
import { MedicationCard } from "./medication-card";
import type { Medication } from "@/lib/queries/medications";

interface MedicationsListProps {
  medications: Medication[];
  onEdit?: (medication: Medication) => void;
  onPhotoUpload?: (medication: Medication) => void;
}

export function MedicationsList({ medications, onEdit, onPhotoUpload }: MedicationsListProps) {
  const [view, setView] = React.useState<"grid" | "list">("grid");

  if (medications.length === 0) {
    return (
      <EmptyState
        icon={<IconPill className="h-12 w-12" />}
        title="No medications"
        description="Add your first medication to start tracking. You can add dosage, frequency, and even upload a photo."
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* View Toggle */}
      <div className="flex justify-end">
        <ViewToggle view={view} onViewChange={setView} />
      </div>

      {/* Medications Grid/List */}
      {view === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {medications.map((medication) => (
            <MedicationCard
              key={medication.id}
              medication={medication}
              variant="grid"
              onEdit={onEdit}
              onPhotoUpload={onPhotoUpload}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {medications.map((medication) => (
            <MedicationCard
              key={medication.id}
              medication={medication}
              variant="list"
              onEdit={onEdit}
              onPhotoUpload={onPhotoUpload}
            />
          ))}
        </div>
      )}
    </div>
  );
}
