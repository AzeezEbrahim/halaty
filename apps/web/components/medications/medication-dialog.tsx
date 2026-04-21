"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { IconPill, IconPlus, IconDeviceFloppy, IconPhoto, IconX } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";
import { Switch } from "@workspace/ui/components/switch";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { DatePicker } from "@workspace/ui/components/date-picker";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { cn } from "@workspace/ui/lib/utils";
import { DOSAGE_UNITS, FREQUENCY_UNITS } from "@workspace/types/medication";
import { createMedication, updateMedication, uploadMedicationPhoto } from "@/lib/actions/medications";
import type { Medication } from "@/lib/queries/medications";
import { useLocale } from "@/components/providers/locale-provider";
import {
  MEDICATION_ALLOWED_MIME_TYPES,
  MEDICATION_MAX_SIZE_BYTES,
} from "@/lib/storage/constraints";
import { getHumanReadableLimit, STORAGE_BUCKETS } from "@workspace/supabase/storage";

interface MedicationDialogProps {
  profileId: string;
  medication?: Medication | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MedicationDialog({
  profileId,
  medication,
  open,
  onOpenChange,
}: MedicationDialogProps) {
  const { t } = useLocale();
  const acceptTypes = React.useMemo(
    () => MEDICATION_ALLOWED_MIME_TYPES.join(","),
    []
  );
  const isEditing = !!medication;
  const [isOngoing, setIsOngoing] = React.useState(false);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [startDate, setStartDate] = React.useState<string>("");
  const [endDate, setEndDate] = React.useState<string>("");
  const [dosageUnit, setDosageUnit] = React.useState<string>("");
  const [frequencyCount, setFrequencyCount] = React.useState<string>("");
  const [frequencyUnit, setFrequencyUnit] = React.useState<string>("");
  const [isAsNeeded, setIsAsNeeded] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Format date string for input (YYYY-MM-DD)
  const formatDateForInput = (dateString: string | null): string => {
    if (!dateString) return "";
    return dateString.split("T")[0] ?? "";
  };

  // Reset state when dialog opens
  React.useEffect(() => {
    if (open) {
      // Check if medication has no end date (ongoing)
      setIsOngoing(!medication?.end_date);
      setSelectedFile(null);
      setPreviewUrl(null);
      setStartDate(formatDateForInput(medication?.start_date ?? null));
      setEndDate(formatDateForInput(medication?.end_date ?? null));
      setDosageUnit(medication?.dosage_unit ?? "");
      setFrequencyCount(medication?.frequency_count?.toString() ?? "");
      setFrequencyUnit(medication?.frequency_unit === "as_needed" ? "" : (medication?.frequency_unit ?? ""));
      setIsAsNeeded(medication?.frequency_unit === "as_needed");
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

  // Track if we've handled the current state to prevent duplicate toasts
  const handledStateRef = React.useRef<typeof state>(null);

  // Handle form submission result
  React.useEffect(() => {
    // Skip if we've already handled this exact state
    if (state === handledStateRef.current) return;

    const handleSuccess = async () => {
      handledStateRef.current = state;

      // If we have a pending photo and this was a create action, upload it
      if (!isEditing && selectedFile && state?.success && state.data?.medicationId) {
        try {
          const formData = new FormData();
          formData.append("photo", selectedFile);
          await uploadMedicationPhoto(state.data.medicationId, formData);
        } catch (error) {
          console.error("Failed to upload photo:", error);
          // Don't block the success - photo can be uploaded later
        }
      }
      toast.success(isEditing ? t("medicationDialog.updateSuccess") : t("medicationDialog.addSuccess"));
      onOpenChange(false);
    };

    if (state?.success) {
      handleSuccess();
    } else if (state && !state.success && state.error?._form) {
      handledStateRef.current = state;
      toast.error(state.error._form[0]);
    }
  }, [state, isEditing, onOpenChange, selectedFile]);

  // Reset form when dialog closes
  const formRef = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => {
    if (!open && formRef.current) {
      formRef.current.reset();
    }
  }, [open]);

  // Handle file selection
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!(MEDICATION_ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
      toast.error(t("medicationDialog.invalidFormat"));
      return;
    }

    // Validate file size against bucket limits
    if (file.size > MEDICATION_MAX_SIZE_BYTES) {
      toast.error(t("medicationDialog.fileTooLarge").replace("{limit}", getHumanReadableLimit(STORAGE_BUCKETS.MEDICATIONS)));
      return;
    }

    setSelectedFile(file);

    // Create preview
    const reader = new FileReader();
    reader.onload = (ev) => {
      setPreviewUrl(ev.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-lg w-full p-0 flex flex-col h-full overflow-hidden">
        <SheetHeader className="px-6 pt-6 pb-4 border-b bg-muted/30 flex-shrink-0">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <div className="flex items-center justify-center h-9 w-9 rounded-full bg-primary/10">
              <IconPill className="h-5 w-5 text-primary" />
            </div>
            {isEditing ? t("medicationDialog.editTitle") : t("medicationDialog.addTitle")}
          </SheetTitle>
          <SheetDescription>
            {isEditing
              ? t("medicationDialog.editDescription")
              : t("medicationDialog.addDescription")}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto">
          <form ref={formRef} action={formAction} className="px-6 py-5 space-y-5">
            {/* Hidden profile ID for create */}
            {!isEditing && <input type="hidden" name="profileId" value={profileId} />}

            {/* Photo Upload Section */}
            <div className="space-y-2">
              <Label>{t("medicationDialog.photoLabel")}</Label>
              {previewUrl ? (
                <div className="relative">
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className="w-full h-32 object-cover rounded-lg"
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    className="absolute top-2 end-2 h-8 w-8"
                    onClick={handleClearFile}
                  >
                    <IconX className="h-4 w-4" />
                    <span className="sr-only">{t("medicationDialog.removePhoto")}</span>
                  </Button>
                </div>
              ) : medication?.photo_path ? (
                <div className="relative">
                  <img
                    src={`/api/medications/${medication.id}/photo`}
                    alt={medication.name}
                    className="w-full h-32 object-cover rounded-lg"
                  />
                  <p className="text-xs text-muted-foreground mt-1">{t("medicationDialog.selectNewPhoto")}</p>
                </div>
              ) : (
                <div
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 p-4 border-2 border-dashed rounded-lg cursor-pointer transition-colors",
                    "border-muted-foreground/25 hover:border-primary/50"
                  )}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <IconPhoto className="h-6 w-6 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    {t("medicationDialog.uploadPhoto")}
                  </p>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept={acceptTypes}
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>

            {/* Name (required) */}
            <div className="space-y-2">
              <Label htmlFor="name">
                {t("medicationDialog.nameLabel")} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="name"
                name="name"
                defaultValue={medication?.name ?? ""}
                placeholder={t("medicationDialog.namePlaceholder")}
                required
              />
              {state && !state.success && state.error?.name && (
                <p className="text-sm text-destructive">{state.error.name[0]}</p>
              )}
            </div>

            {/* Dosage: amount + unit */}
            <div className="space-y-2">
              <Label>{t("medicationDialog.dosageLabel")}</Label>
              <div className="grid gap-2 grid-cols-2">
                <Input
                  id="dosageAmount"
                  name="dosageAmount"
                  type="number"
                  step="any"
                  min="0"
                  defaultValue={medication?.dosage_amount ?? ""}
                  placeholder={t("medicationDialog.dosageAmountPlaceholder")}
                />
                <Select value={dosageUnit} onValueChange={setDosageUnit}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("medicationDialog.dosageUnitPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {DOSAGE_UNITS.map((unit) => (
                      <SelectItem key={unit} value={unit}>
                        {t(`medicationDialog.dosageUnits.${unit}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <input type="hidden" name="dosageUnit" value={dosageUnit} />
              </div>
            </div>

            {/* Frequency */}
            <div className="space-y-3">
              <Label>{t("medicationDialog.frequencyLabel")}</Label>
              {!isAsNeeded && (
                <div className="grid gap-2 grid-cols-2">
                  <Input
                    id="frequencyCount"
                    type="number"
                    min="1"
                    step="1"
                    value={frequencyCount}
                    onChange={(e) => setFrequencyCount(e.target.value)}
                    placeholder={t("medicationDialog.frequencyCountPlaceholder")}
                  />
                  <Select value={frequencyUnit} onValueChange={setFrequencyUnit}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("medicationDialog.frequencyUnitPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {FREQUENCY_UNITS.map((unit) => (
                        <SelectItem key={unit} value={unit}>
                          {t(`medicationDialog.frequencyUnits.${unit}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="flex items-center space-x-2 rtl:space-x-reverse">
                <Checkbox
                  id="isAsNeeded"
                  checked={isAsNeeded}
                  onCheckedChange={(checked) => {
                    setIsAsNeeded(checked === true);
                    if (checked) {
                      setFrequencyCount("");
                      setFrequencyUnit("");
                    }
                  }}
                />
                <Label htmlFor="isAsNeeded" className="text-sm font-normal cursor-pointer">
                  {t("medicationDialog.asNeeded")}
                </Label>
              </div>
              <input type="hidden" name="frequencyCount" value={isAsNeeded ? "" : frequencyCount} />
              <input type="hidden" name="frequencyUnit" value={isAsNeeded ? "as_needed" : frequencyUnit} />
            </div>

            {/* Instructions */}
            <div className="space-y-2">
              <Label htmlFor="instructions">{t("medicationDialog.instructionsLabel")}</Label>
              <Textarea
                id="instructions"
                name="instructions"
                defaultValue={medication?.instructions ?? ""}
                placeholder={t("medicationDialog.instructionsPlaceholder")}
                rows={2}
              />
            </div>

            {/* Start Date and Ongoing Checkbox */}
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("medicationDialog.startDateLabel")}</Label>
                  <DatePicker
                    value={startDate}
                    onChange={setStartDate}
                    placeholder={t("medicationDialog.selectDate")}
                    name="startDate"
                  />
                </div>
                {!isOngoing && (
                  <div className="space-y-2">
                    <Label>{t("medicationDialog.endDateLabel")}</Label>
                    <DatePicker
                      value={endDate}
                      onChange={setEndDate}
                      placeholder={t("medicationDialog.selectDate")}
                      name="endDate"
                    />
                  </div>
                )}
              </div>

              {/* Ongoing medication checkbox */}
              <div className="flex items-center space-x-2 rtl:space-x-reverse rtl:space-x-reverse">
                <Checkbox
                  id="isOngoing"
                  checked={isOngoing}
                  onCheckedChange={(checked) => setIsOngoing(checked === true)}
                />
                <Label htmlFor="isOngoing" className="text-sm font-normal cursor-pointer">
                  {t("medicationDialog.ongoingMedication")}
                </Label>
              </div>
              {isOngoing && <input type="hidden" name="endDate" value="" />}
            </div>

            {/* Active Status */}
            <div className="flex items-center justify-between rounded-lg border p-3">
              <Label htmlFor="isActive">{t("medicationDialog.currentlyTaking")}</Label>
              <Switch
                id="isActive"
                name="isActive"
                defaultChecked={medication?.is_active ?? true}
                value="true"
              />
            </div>

            {/* Spacer for footer */}
            <div className="h-4" />
          </form>
        </div>

        <SheetFooter className="px-6 py-4 border-t bg-muted/30 flex-shrink-0">
          <div className="flex gap-3 w-full sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="flex-1 sm:flex-none"
            >
              {t("medicationDialog.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="flex-1 sm:flex-none"
              onClick={() => formRef.current?.requestSubmit()}
            >
              {isPending ? (
                t("medicationDialog.saving")
              ) : isEditing ? (
                <>
                  <IconDeviceFloppy className="me-2 h-4 w-4" />
                  {t("medicationDialog.saveChanges")}
                </>
              ) : (
                <>
                  <IconPlus className="me-2 h-4 w-4" />
                  {t("medicationDialog.addMedication")}
                </>
              )}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
