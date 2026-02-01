"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { IconPill, IconPlus } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { MedicationFilters } from "@/components/medications/medication-filters";
import { MedicationsList } from "@/components/medications/medications-list";
import { MedicationDialog } from "@/components/medications/medication-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { deleteMedication } from "@/lib/actions/medications";
import type { Medication } from "@/lib/queries/medications";

interface MedicationsPageClientProps {
  medications: Medication[];
  profileId: string;
}

export function MedicationsPageClient({
  medications,
  profileId,
}: MedicationsPageClientProps) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingMedication, setEditingMedication] = React.useState<Medication | null>(null);

  // Delete confirmation state
  const [deleteConfirm, setDeleteConfirm] = React.useState<{
    open: boolean;
    ids: string[];
  }>({ open: false, ids: [] });
  const [isDeleting, setIsDeleting] = React.useState(false);

  const handleEdit = (medication: Medication) => {
    setEditingMedication(medication);
    setDialogOpen(true);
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

  const handleBulkDelete = (ids: string[]) => {
    if (ids.length === 0) return;
    setDeleteConfirm({ open: true, ids });
  };

  const performDelete = async () => {
    setIsDeleting(true);
    try {
      let successCount = 0;
      let failCount = 0;

      for (const id of deleteConfirm.ids) {
        const result = await deleteMedication(id);
        if (result.success) {
          successCount++;
        } else {
          failCount++;
        }
      }

      if (successCount > 0) {
        toast.success(
          `Deleted ${successCount} ${successCount === 1 ? "medication" : "medications"}`
        );
        router.refresh();
      }
      if (failCount > 0) {
        toast.error(`Failed to delete ${failCount} ${failCount === 1 ? "medication" : "medications"}`);
      }
    } catch {
      toast.error("An error occurred while deleting");
    } finally {
      setIsDeleting(false);
    }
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
        onBulkDelete={handleBulkDelete}
      />

      {/* Add/Edit Dialog */}
      <MedicationDialog
        profileId={profileId}
        medication={editingMedication}
        open={dialogOpen}
        onOpenChange={handleDialogClose}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteConfirm.open}
        onOpenChange={(open) => setDeleteConfirm((prev) => ({ ...prev, open }))}
        title={`Delete ${deleteConfirm.ids.length === 1 ? "medication" : "medications"}?`}
        description={
          deleteConfirm.ids.length === 1
            ? "Are you sure you want to delete this medication? This action cannot be undone."
            : `Are you sure you want to delete ${deleteConfirm.ids.length} medications? This action cannot be undone.`
        }
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={performDelete}
        isLoading={isDeleting}
      />
    </div>
  );
}
