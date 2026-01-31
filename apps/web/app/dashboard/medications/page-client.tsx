"use client";

import * as React from "react";
import { IconPill, IconPlus } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { MedicationFilters } from "@/components/medications/medication-filters";
import { MedicationsList } from "@/components/medications/medications-list";
import { MedicationDialog } from "@/components/medications/medication-dialog";
import { MedicationPhotoUpload } from "@/components/medications/medication-photo-upload";
import type { Medication } from "@/lib/queries/medications";
import type { Document } from "@/lib/queries/documents";
import type { ImagingStudy } from "@/lib/queries/imaging";

interface MedicationsPageClientProps {
  medications: Medication[];
  profileId: string;
  documents: Document[];
  imagingStudies: ImagingStudy[];
}

export function MedicationsPageClient({
  medications,
  profileId,
  documents,
  imagingStudies,
}: MedicationsPageClientProps) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingMedication, setEditingMedication] = React.useState<Medication | null>(null);
  const [photoUploadMedication, setPhotoUploadMedication] = React.useState<Medication | null>(null);

  const handleEdit = (medication: Medication) => {
    setEditingMedication(medication);
    setDialogOpen(true);
  };

  const handlePhotoUpload = (medication: Medication) => {
    setPhotoUploadMedication(medication);
  };

  const handleDialogClose = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setEditingMedication(null);
    }
  };

  const handleAddNew = () => {
    setEditingMedication(null);
    setDialogOpen(true);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <IconPill className="h-6 w-6" />
            Medications
          </h1>
          <p className="text-muted-foreground">
            Track your medications, dosages, and schedules
          </p>
        </div>
        <Button onClick={handleAddNew}>
          <IconPlus className="mr-2 h-4 w-4" />
          Add Medication
        </Button>
      </div>

      {/* Filters */}
      <MedicationFilters />

      {/* Medications List */}
      <MedicationsList
        medications={medications}
        onEdit={handleEdit}
        onPhotoUpload={handlePhotoUpload}
      />

      {/* Add/Edit Dialog */}
      <MedicationDialog
        profileId={profileId}
        medication={editingMedication}
        open={dialogOpen}
        onOpenChange={handleDialogClose}
        documents={documents}
        imagingStudies={imagingStudies}
      />

      {/* Photo Upload Dialog */}
      <MedicationPhotoUpload
        medication={photoUploadMedication}
        open={!!photoUploadMedication}
        onOpenChange={(open) => {
          if (!open) setPhotoUploadMedication(null);
        }}
      />
    </div>
  );
}
