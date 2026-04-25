"use client";

import * as React from "react";
import {
  IconAlertCircle,
  IconCircleCheck,
  IconLoader,
  IconPlayerPause,
  IconPlayerPlay,
  IconX,
} from "@tabler/icons-react";

import { Button } from "@workspace/ui/components/button";
import { Progress } from "@workspace/ui/components/progress";
import { useUploadQueue } from "@/lib/stores/upload-queue";
import type { UploadJob } from "@/lib/upload/types";

interface UploadJobRowProps {
  job: UploadJob;
  compact?: boolean;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function UploadJobRow({ job, compact = false }: UploadJobRowProps) {
  const pause = useUploadQueue((s) => s.pause);
  const resume = useUploadQueue((s) => s.resume);
  const cancel = useUploadQueue((s) => s.cancel);
  const retry = useUploadQueue((s) => s.retry);

  const pct = Math.round((job.progress ?? 0) * 100);

  let icon: React.ReactNode;
  let statusText: string;
  switch (job.status) {
    case "uploading":
      icon = <IconLoader className="h-4 w-4 animate-spin text-blue-500" />;
      statusText = `${pct}%`;
      break;
    case "completed":
      icon = <IconCircleCheck className="h-4 w-4 text-green-500" />;
      statusText = "Done";
      break;
    case "failed":
      icon = <IconAlertCircle className="h-4 w-4 text-red-500" />;
      statusText = "Failed";
      break;
    case "paused":
      icon = <IconPlayerPause className="h-4 w-4 text-amber-500" />;
      statusText = `Paused at ${pct}%`;
      break;
    default:
      icon = <IconLoader className="h-4 w-4 text-muted-foreground" />;
      statusText = "Queued";
  }

  return (
    <div className={compact ? "py-1.5" : "py-2"}>
      <div className="flex items-center gap-2 mb-1">
        {icon}
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium truncate" title={job.fileName}>
            {job.fileName}
          </div>
          <div className="text-xs text-muted-foreground">
            {statusText} · {formatBytes(job.fileSize)}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {job.status === "uploading" && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => pause(job.id)}
              aria-label="Pause"
            >
              <IconPlayerPause className="h-3.5 w-3.5" />
            </Button>
          )}
          {job.status === "paused" && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => resume(job.id)}
              aria-label="Resume"
            >
              <IconPlayerPlay className="h-3.5 w-3.5" />
            </Button>
          )}
          {job.status === "failed" && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => retry(job.id)}
            >
              Retry
            </Button>
          )}
          {job.status !== "completed" && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => cancel(job.id)}
              aria-label="Cancel"
            >
              <IconX className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
      {(job.status === "uploading" || job.status === "paused") && (
        <Progress value={pct} className="h-1" />
      )}
      {job.status === "failed" && job.error && (
        <div className="text-xs text-red-500 truncate" title={job.error}>
          {job.error}
        </div>
      )}
    </div>
  );
}
