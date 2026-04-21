"use client";

import * as React from "react";
import { IconX, IconTrash } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";

interface BulkActionsBarProps {
  selectedCount: number;
  onClearSelection: () => void;
  onDelete: () => void;
  isDeleting?: boolean;
  className?: string;
  /** Additional actions to render between clear and delete */
  additionalActions?: React.ReactNode;
}

export function BulkActionsBar({
  selectedCount,
  onClearSelection,
  onDelete,
  isDeleting = false,
  className,
  additionalActions,
}: BulkActionsBarProps) {
  if (selectedCount === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 sm:gap-4 rounded-lg border bg-muted/50 px-3 sm:px-4 py-2.5 sm:py-3",
        className
      )}
    >
      {/* Left: Selection count and clear */}
      <div className="flex items-center gap-2 sm:gap-3">
        <span className="text-xs sm:text-sm font-medium whitespace-nowrap">
          {selectedCount} selected
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={onClearSelection}
          className="h-7 gap-1 px-2"
        >
          <IconX className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Clear</span>
        </Button>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2">
        {additionalActions}
        <Button
          variant="destructive"
          size="sm"
          onClick={onDelete}
          disabled={isDeleting}
          className="gap-1"
        >
          <IconTrash className="h-4 w-4" />
          <span className="hidden sm:inline">Delete</span>
        </Button>
      </div>
    </div>
  );
}
