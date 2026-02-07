"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  IconPill,
  IconDotsVertical,
  IconPencil,
  IconTrash,
  IconCheck,
  IconX,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent } from "@workspace/ui/components/card";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Switch } from "@workspace/ui/components/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { cn } from "@workspace/ui/lib/utils";
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { Medication } from "@/lib/queries/medications";
import { toggleMedicationActive, deleteMedication } from "@/lib/actions/medications";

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

  const formatFrequency = (frequency: string | null): string => {
    if (!frequency) return "";
    return frequency;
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
        <div className="shrink-0 flex items-center justify-center h-10 w-10 rounded-lg bg-muted overflow-hidden">
          {medication.photo_path ? (
            <img
              src={`/api/medications/${medication.id}/photo`}
              alt={medication.name}
              className="h-10 w-10 rounded-lg object-cover"
            />
          ) : (
            <IconPill className="h-5 w-5 text-muted-foreground" />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-medium truncate" dir="auto">{medication.name}</h3>
            <Badge variant={medication.is_active ? "default" : "secondary"}>
              {medication.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
          <div className="flex items-center gap-4 text-sm text-muted-foreground mt-1">
            {medication.dosage && <span>{medication.dosage}</span>}
            {medication.frequency && (
              <span className="truncate" dir="auto">{formatFrequency(medication.frequency)}</span>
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

  // Grid variant
  return (
    <Card className={cn(
      "group relative overflow-hidden transition-all hover:shadow-md",
      !medication.is_active && "opacity-60",
      isSelected && "ring-2 ring-primary"
    )}>
      {/* Image area */}
      <div className="relative aspect-[4/3] bg-muted/50 overflow-hidden">
        {medication.photo_path ? (
          <img
            src={`/api/medications/${medication.id}/photo`}
            alt={medication.name}
            className="h-full w-full object-contain p-2"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
              <IconPill className="h-8 w-8 text-muted-foreground/60" />
            </div>
          </div>
        )}

        {/* Overlay controls - checkbox & menu */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-2.5">
          {onSelect ? (
            <Checkbox
              checked={isSelected}
              onCheckedChange={onSelect}
              aria-label={`Select ${medication.name}`}
              className="h-5 w-5 border-2 border-muted-foreground/30 bg-background/90 backdrop-blur-sm data-[state=checked]:bg-primary data-[state=checked]:border-primary"
            />
          ) : (
            <div />
          )}
          <div className="opacity-0 group-hover:opacity-100 transition-opacity">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 bg-background/90 backdrop-blur-sm hover:bg-background shadow-sm"
                >
                  <IconDotsVertical className="h-4 w-4" />
                  <span className="sr-only">Open menu</span>
                </Button>
              </DropdownMenuTrigger>
              {menuContent}
            </DropdownMenu>
          </div>
        </div>
      </div>

      <CardContent className="p-3.5">
        {/* Name & dosage */}
        <h3 className="font-semibold text-sm truncate mb-0.5" dir="auto">{medication.name}</h3>
        {(medication.dosage || medication.frequency) && (
          <p className="text-xs text-muted-foreground truncate mb-3" dir="auto">
            {[medication.dosage, medication.frequency && formatFrequency(medication.frequency)]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        {!medication.dosage && !medication.frequency && <div className="mb-3" />}

        {/* Footer with status toggle */}
        <div className="flex items-center justify-between pt-2.5 border-t">
          <Badge
            variant="outline"
            className={cn(
              "text-xs font-normal",
              medication.is_active
                ? "border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-950 dark:text-green-400"
                : "border-muted text-muted-foreground"
            )}
          >
            {medication.is_active ? (
              <>
                <IconCheck className="me-1 h-3 w-3" />
                Active
              </>
            ) : (
              <>
                <IconX className="me-1 h-3 w-3" />
                Inactive
              </>
            )}
          </Badge>

          <Switch
            checked={medication.is_active}
            onCheckedChange={handleToggleActive}
            disabled={isTogglingActive}
            aria-label={medication.is_active ? "Mark as inactive" : "Mark as active"}
          />
        </div>

        {confirmDialog}
      </CardContent>
    </Card>
  );
}
