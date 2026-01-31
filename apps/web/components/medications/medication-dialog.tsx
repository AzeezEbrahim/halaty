"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { IconPill, IconPlus, IconDeviceFloppy, IconFile, IconPhoto } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";
import { Switch } from "@workspace/ui/components/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { createMedication, updateMedication } from "@/lib/actions/medications";
import type { Medication } from "@/lib/queries/medications";
import type { Document } from "@/lib/queries/documents";
import type { ImagingStudy } from "@/lib/queries/imaging";

interface MedicationDialogProps {
  profileId: string;
  medication?: Medication | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documents?: Document[];
  imagingStudies?: ImagingStudy[];
}

export function MedicationDialog({
  profileId,
  medication,
  open,
  onOpenChange,
  documents = [],
  imagingStudies = [],
}: MedicationDialogProps) {
  const isEditing = !!medication;
  const [selectedDocumentId, setSelectedDocumentId] = React.useState<string | null>(null);
  const [selectedImagingId, setSelectedImagingId] = React.useState<string | null>(null);

  // Reset selections when dialog opens
  React.useEffect(() => {
    if (open) {
      // Cast medication to include the new fields (may be undefined in old data)
      const med = medication as (Medication & { prescription_document_id?: string; related_imaging_id?: string }) | null | undefined;
      setSelectedDocumentId(med?.prescription_document_id ?? null);
      setSelectedImagingId(med?.related_imaging_id ?? null);
    }
  }, [open, medication]);

  // Create action with profile ID bound
  const createAction = React.useMemo(
    () => createMedication,
    []
  );

  // Update action with medication ID bound
  const updateAction = React.useMemo(() => {
    if (!medication) return createAction;
    return updateMedication.bind(null, medication.id);
  }, [medication, createAction]);

  const action = isEditing ? updateAction : createAction;
  const [state, formAction, isPending] = useActionState(action, null);

  // Handle form submission result
  React.useEffect(() => {
    if (state?.success) {
      toast.success(isEditing ? "Medication updated successfully" : "Medication added successfully");
      onOpenChange(false);
    } else if (state && !state.success && state.error?._form) {
      toast.error(state.error._form[0]);
    }
  }, [state, isEditing, onOpenChange]);

  // Reset form when dialog closes
  const formRef = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => {
    if (!open && formRef.current) {
      formRef.current.reset();
    }
  }, [open]);

  const formatDateForInput = (dateString: string | null): string => {
    if (!dateString) return "";
    return dateString.split("T")[0] ?? "";
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <IconPill className="h-5 w-5" />
            {isEditing ? "Edit Medication" : "Add Medication"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update the medication details below."
              : "Enter the medication details. You can add a photo after saving."}
          </DialogDescription>
        </DialogHeader>

        <form ref={formRef} action={formAction} className="space-y-4">
          {/* Hidden profile ID for create */}
          {!isEditing && <input type="hidden" name="profileId" value={profileId} />}

          {/* Name (required) */}
          <div className="space-y-2">
            <Label htmlFor="name">
              Medication Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="name"
              name="name"
              defaultValue={medication?.name ?? ""}
              placeholder="e.g., Aspirin, Lisinopril"
              required
            />
            {state && !state.success && state.error?.name && (
              <p className="text-sm text-destructive">{state.error.name[0]}</p>
            )}
          </div>

          {/* Dosage and Frequency */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="dosage">Dosage</Label>
              <Input
                id="dosage"
                name="dosage"
                defaultValue={medication?.dosage ?? ""}
                placeholder="e.g., 100mg, 2 tablets"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="frequency">Frequency</Label>
              <Input
                id="frequency"
                name="frequency"
                defaultValue={medication?.frequency ?? ""}
                placeholder="e.g., Twice daily, As needed"
              />
            </div>
          </div>

          {/* Instructions */}
          <div className="space-y-2">
            <Label htmlFor="instructions">Instructions</Label>
            <Textarea
              id="instructions"
              name="instructions"
              defaultValue={medication?.instructions ?? ""}
              placeholder="e.g., Take with food, Avoid alcohol"
              rows={2}
            />
          </div>

          {/* Start and End Date */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="startDate">Start Date</Label>
              <Input
                id="startDate"
                name="startDate"
                type="date"
                defaultValue={formatDateForInput(medication?.start_date ?? null)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="endDate">End Date</Label>
              <Input
                id="endDate"
                name="endDate"
                type="date"
                defaultValue={formatDateForInput(medication?.end_date ?? null)}
              />
            </div>
          </div>

          {/* Active Status */}
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div className="space-y-0.5">
              <Label htmlFor="isActive" className="text-base">Active Medication</Label>
              <p className="text-sm text-muted-foreground">
                Mark as active if you're currently taking this medication
              </p>
            </div>
            <Switch
              id="isActive"
              name="isActive"
              defaultChecked={medication?.is_active ?? true}
              value="true"
            />
          </div>

          {/* Related Documents/Imaging */}
          {(documents.length > 0 || imagingStudies.length > 0) && (
            <div className="space-y-4 pt-2">
              <div className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <IconFile className="h-4 w-4" />
                Link to Records (Optional)
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* Prescription Document */}
                {documents.length > 0 && (
                  <div className="space-y-2">
                    <Label htmlFor="prescriptionDocumentId">Prescription Document</Label>
                    <Select
                      value={selectedDocumentId ?? "none"}
                      onValueChange={(value) => setSelectedDocumentId(value === "none" ? null : value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a document" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        {documents.map((doc) => (
                          <SelectItem key={doc.id} value={doc.id}>
                            {doc.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <input
                      type="hidden"
                      name="prescriptionDocumentId"
                      value={selectedDocumentId ?? ""}
                    />
                  </div>
                )}

                {/* Related Imaging */}
                {imagingStudies.length > 0 && (
                  <div className="space-y-2">
                    <Label htmlFor="relatedImagingId">Related Imaging</Label>
                    <Select
                      value={selectedImagingId ?? "none"}
                      onValueChange={(value) => setSelectedImagingId(value === "none" ? null : value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select imaging study" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        {imagingStudies.map((study) => (
                          <SelectItem key={study.id} value={study.id}>
                            {study.title} ({study.modality})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <input
                      type="hidden"
                      name="relatedImagingId"
                      value={selectedImagingId ?? ""}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                "Saving..."
              ) : isEditing ? (
                <>
                  <IconDeviceFloppy className="mr-2 h-4 w-4" />
                  Save Changes
                </>
              ) : (
                <>
                  <IconPlus className="mr-2 h-4 w-4" />
                  Add Medication
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
