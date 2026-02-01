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
  onEdit?: (medication: Medication) => void;
}

export function MedicationCard({
  medication,
  variant = "grid",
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
    // Simple formatting - could be enhanced with more specific patterns
    return frequency;
  };

  if (variant === "list") {
    return (
      <div
        className={cn(
          "flex items-center gap-4 p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors",
          !medication.is_active && "opacity-60"
        )}
      >
        {/* Icon/Photo */}
        <div className="shrink-0 flex items-center justify-center h-10 w-10 rounded-lg bg-muted">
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
            <h3 className="font-medium truncate">{medication.name}</h3>
            <Badge variant={medication.is_active ? "default" : "secondary"}>
              {medication.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
          <div className="flex items-center gap-4 text-sm text-muted-foreground mt-1">
            {medication.dosage && <span>{medication.dosage}</span>}
            {medication.frequency && (
              <span className="truncate">{formatFrequency(medication.frequency)}</span>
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
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onEdit?.(medication)}>
                <IconPencil className="mr-2 h-4 w-4" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setShowDeleteConfirm(true)}
                disabled={isDeleting}
                className="text-destructive focus:text-destructive"
              >
                <IconTrash className="mr-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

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
        </div>
      </div>
    );
  }

  // Grid variant
  return (
    <Card className={cn("group overflow-hidden", !medication.is_active && "opacity-60")}>
      {/* Top image/icon section */}
      <div className="relative aspect-[4/3] bg-muted">
        {medication.photo_path ? (
          <img
            src={`/api/medications/${medication.id}/photo`}
            alt={medication.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <IconPill className="h-12 w-12 text-muted-foreground" />
          </div>
        )}
        {/* Menu button overlay */}
        <div className="absolute top-2 right-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="secondary"
                size="icon"
                className="h-8 w-8 bg-background/80 backdrop-blur-sm hover:bg-background"
              >
                <IconDotsVertical className="h-4 w-4" />
                <span className="sr-only">Open menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onEdit?.(medication)}>
                <IconPencil className="mr-2 h-4 w-4" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setShowDeleteConfirm(true)}
                disabled={isDeleting}
                className="text-destructive focus:text-destructive"
              >
                <IconTrash className="mr-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <CardContent className="p-4">
        {/* Name */}
        <div className="mb-2">
          <h3 className="font-medium truncate">{medication.name}</h3>
        </div>

        {/* Dosage and frequency */}
        <div className="space-y-1 text-sm text-muted-foreground mb-4">
          {medication.dosage && (
            <div className="flex items-center gap-2">
              <span className="font-medium">Dosage:</span>
              <span className="truncate">{medication.dosage}</span>
            </div>
          )}
          {medication.frequency && (
            <div className="flex items-center gap-2">
              <span className="font-medium">Frequency:</span>
              <span className="truncate">{formatFrequency(medication.frequency)}</span>
            </div>
          )}
        </div>

        {/* Footer with status toggle */}
        <div className="flex items-center justify-between pt-3 border-t">
          <Badge variant={medication.is_active ? "default" : "secondary"}>
            {medication.is_active ? (
              <>
                <IconCheck className="mr-1 h-3 w-3" />
                Active
              </>
            ) : (
              <>
                <IconX className="mr-1 h-3 w-3" />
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
      </CardContent>
    </Card>
  );
}
