"use client";

import * as React from "react";
import { toast } from "sonner";
import Link from "next/link";
import {
  IconDotsVertical,
  IconPencil,
  IconTrash,
  IconSparkles,
  IconFileText,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Switch } from "@workspace/ui/components/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { Medication } from "@/lib/queries/medications";
import { toggleMedicationActive, deleteMedication } from "@/lib/actions/medications";
import { useLocale } from "@/components/providers/locale-provider";
import { RecordCard } from "@/components/shared/record-card";
import { FileTypeIcon } from "@/components/shared/file-type-icon";

interface MedicationCardProps {
  medication: Medication;
  variant?: "grid" | "list";
  isSelected?: boolean;
  onSelect?: (checked: boolean) => void;
  onEdit?: (medication: Medication) => void;
}

export function MedicationCard({
  medication,
  variant = "grid",
  isSelected = false,
  onSelect,
  onEdit,
}: MedicationCardProps) {
  const { t, locale } = useLocale();
  const [isTogglingActive, setIsTogglingActive] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);

  const handleToggleActive = async () => {
    setIsTogglingActive(true);
    try {
      const result = await toggleMedicationActive(medication.id, !medication.is_active);
      if (result.success) {
        toast.success(
          medication.is_active ? "Medication marked as inactive" : "Medication marked as active"
        );
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to update medication status");
      }
    } catch {
      toast.error("An error occurred");
    } finally {
      setIsTogglingActive(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteMedication(medication.id);
      if (result.success) {
        toast.success("Medication deleted successfully");
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to delete medication");
      }
    } catch {
      toast.error("An error occurred while deleting");
    } finally {
      setIsDeleting(false);
    }
  };

  const formatDate = (dateString: string | null): string => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
      // Force the Gregorian calendar. ar-SA defaults to the Islamic
      // (Umm al-Qura) calendar, which Node ICU (server) and browser ICU
      // compute differently — causing a hydration mismatch. Medical record
      // dates are Gregorian, so this is also correct.
      calendar: "gregory",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const formatDateRange = (): string | null => {
    if (!medication.start_date) return null;
    const start = formatDate(medication.start_date);
    if (!medication.end_date) {
      return `${start} — ${t("dataTable.status.ongoing")}`;
    }
    return `${start} — ${formatDate(medication.end_date)}`;
  };

  const formatDosage = (): string => {
    if (!medication.dosage_amount) return "";
    const unitLabel = medication.dosage_unit ? t(`medicationDialog.dosageUnits.${medication.dosage_unit}`) : "";
    return `${medication.dosage_amount} ${unitLabel}`.trim();
  };

  const formatFrequency = (): string => {
    if (!medication.frequency_unit) return "";
    if (medication.frequency_unit === "as_needed") return t("medicationDialog.asNeeded");
    if (!medication.frequency_count) return "";
    const count = medication.frequency_count;
    const unit = medication.frequency_unit;
    // Special labels for count=1
    if (count === 1) {
      const label = t(`medicationDialog.frequencySingular.${unit}`);
      if (label) return label;
    }
    return t("medicationDialog.everyN")
      .replace("{count}", String(count))
      .replace("{unit}", t(`medicationDialog.frequencyUnitsPlural.${unit}`));
  };

  const menuContent = (
    <DropdownMenuContent align="end">
      <DropdownMenuItem onClick={() => onEdit?.(medication)}>
        <IconPencil className="me-2 h-4 w-4" />
        Edit
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={() => setShowDeleteConfirm(true)}
        disabled={isDeleting}
        className="text-destructive focus:text-destructive"
      >
        <IconTrash className="me-2 h-4 w-4" />
        Delete
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  const confirmDialog = (
    <ConfirmDialog
      open={showDeleteConfirm}
      onOpenChange={setShowDeleteConfirm}
      title="Delete Medication"
      description="Are you sure you want to delete this medication? This action cannot be undone."
      confirmLabel="Delete"
      variant="destructive"
      onConfirm={handleDelete}
      isLoading={isDeleting}
    />
  );

  if (variant === "list") {
    return (
      <div
        className={cn(
          "flex items-center gap-4 p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors",
          !medication.is_active && "opacity-60"
        )}
      >
        {/* Icon/Photo */}
        <div className="shrink-0 overflow-hidden">
          {medication.photo_path ? (
            <img
              src={`/api/medications/${medication.id}/photo`}
              alt={medication.name}
              className="h-10 w-10 rounded-lg object-cover"
            />
          ) : (
            <FileTypeIcon type="medication" size="md" />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-medium truncate" dir="auto">{medication.name}</h3>
            {medication.ai_suggested && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <IconSparkles className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("healthData.medications.aiSuggested")}</p></TooltipContent>
              </Tooltip>
            )}
            <Badge variant={medication.is_active ? "default" : "secondary"}>
              {medication.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
          <div className="flex items-center gap-4 text-sm text-muted-foreground mt-1">
            {medication.dosage_amount && <span>{formatDosage()}</span>}
            {medication.frequency_unit && (
              <span className="truncate" dir="auto">{formatFrequency()}</span>
            )}
            {formatDateRange() && (
              <span className="text-xs truncate">{formatDateRange()}</span>
            )}
            {medication.source_document && (
              <Link
                href={`/dashboard/documents/${medication.source_document.id}`}
                className="flex items-center gap-1 text-xs hover:text-foreground hover:underline truncate"
                title={medication.source_document.title ?? undefined}
              >
                <IconFileText className="h-3 w-3 shrink-0" />
                <span className="truncate">{medication.source_document.title ?? medication.source_document.id.slice(0, 8)}</span>
              </Link>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="shrink-0 flex items-center gap-2">
          <Switch
            checked={medication.is_active}
            onCheckedChange={handleToggleActive}
            disabled={isTogglingActive}
            aria-label={medication.is_active ? "Mark as inactive" : "Mark as active"}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <IconDotsVertical className="h-4 w-4" />
                <span className="sr-only">Open menu</span>
              </Button>
            </DropdownMenuTrigger>
            {menuContent}
          </DropdownMenu>
          {confirmDialog}
        </div>
      </div>
    );
  }

  // Grid variant — uses RecordCard
  const dosage = formatDosage();
  const freq = formatFrequency();
  const dateRange = formatDateRange();

  return (
    <>
      <RecordCard
        isSelected={isSelected}
        onSelect={onSelect}
        selectLabel={`Select ${medication.name}`}
        dimmed={!medication.is_active}
        menuContent={menuContent}
        thumbnail={
          medication.photo_path ? (
            <img
              src={`/api/medications/${medication.id}/photo`}
              alt={medication.name}
              className="h-full w-full object-contain p-2"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <FileTypeIcon type="medication" size="lg" />
            </div>
          )
        }
      >
        {/* Row 1: Name + active toggle */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <h3 className="font-semibold text-sm truncate" dir="auto">{medication.name}</h3>
            {medication.ai_suggested && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <IconSparkles className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("healthData.medications.aiSuggested")}</p></TooltipContent>
              </Tooltip>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-[10px] font-medium text-muted-foreground">
              {medication.is_active ? t("dataTable.status.active") : t("dataTable.status.inactive")}
            </span>
            <Switch
              checked={medication.is_active}
              onCheckedChange={handleToggleActive}
              disabled={isTogglingActive}
              aria-label={medication.is_active ? "Mark as inactive" : "Mark as active"}
              className="scale-75 origin-center"
            />
          </div>
        </div>
        {/* Row 2: Dosage & frequency badges */}
        {(dosage || freq) && (
          <div className="flex items-center gap-1.5 mt-1.5">
            {dosage && (
              <Badge variant="secondary" className="text-xs px-2 py-0.5 font-normal">
                {dosage}
              </Badge>
            )}
            {freq && (
              <Badge variant="outline" className="text-xs px-2 py-0.5 font-normal">
                {freq}
              </Badge>
            )}
          </div>
        )}
        {/* Row 3: Date range */}
        {dateRange && (
          <p className="text-xs text-muted-foreground/70 truncate mt-1.5">
            {dateRange}
          </p>
        )}
        {/* Row 4: Source document */}
        {medication.source_document && (
          <Link
            href={`/dashboard/documents/${medication.source_document.id}`}
            className="flex items-center gap-1 text-xs text-muted-foreground/70 hover:text-foreground mt-1 truncate"
            title={medication.source_document.title ?? undefined}
          >
            <IconFileText className="h-3 w-3 shrink-0" />
            <span className="truncate">{medication.source_document.title ?? medication.source_document.id.slice(0, 8)}</span>
          </Link>
        )}
      </RecordCard>

      {confirmDialog}
    </>
  );
}
