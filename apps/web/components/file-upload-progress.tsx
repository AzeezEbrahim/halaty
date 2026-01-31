"use client";

import * as React from "react";
import { IconFile, IconCheck, IconX, IconLoader2 } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";
import { Progress } from "@workspace/ui/components/progress";

export type UploadStatus = "uploading" | "success" | "error";

interface FileUploadProgressProps {
  fileName: string;
  progress: number;
  status: UploadStatus;
  error?: string;
  onCancel?: () => void;
  onRetry?: () => void;
  className?: string;
}

export function FileUploadProgress({
  fileName,
  progress,
  status,
  error,
  onCancel,
  onRetry,
  className,
}: FileUploadProgressProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-lg border p-3",
        status === "error" && "border-destructive/50 bg-destructive/5",
        status === "success" && "border-green-500/50 bg-green-500/5",
        className
      )}
    >
      {/* Icon */}
      <div
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
          status === "uploading" && "bg-primary/10 text-primary",
          status === "success" && "bg-green-500/10 text-green-500",
          status === "error" && "bg-destructive/10 text-destructive"
        )}
      >
        {status === "uploading" && (
          <IconLoader2 className="h-5 w-5 animate-spin" />
        )}
        {status === "success" && <IconCheck className="h-5 w-5" />}
        {status === "error" && <IconX className="h-5 w-5" />}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium truncate">{fileName}</p>
          {status === "uploading" && (
            <span className="text-xs text-muted-foreground shrink-0">
              {progress}%
            </span>
          )}
        </div>

        {status === "uploading" && (
          <Progress value={progress} className="h-1.5 mt-2" />
        )}

        {status === "error" && error && (
          <p className="text-xs text-destructive mt-1">{error}</p>
        )}

        {status === "success" && (
          <p className="text-xs text-green-600 dark:text-green-400 mt-1">
            Upload complete
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="shrink-0">
        {status === "uploading" && onCancel && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={onCancel}
          >
            <IconX className="h-4 w-4" />
            <span className="sr-only">Cancel upload</span>
          </Button>
        )}
        {status === "error" && onRetry && (
          <Button variant="ghost" size="sm" onClick={onRetry}>
            Retry
          </Button>
        )}
      </div>
    </div>
  );
}
