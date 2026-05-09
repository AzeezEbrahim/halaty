"use client";

import * as React from "react";
import {
  IconAlertCircle,
  IconCircleCheck,
  IconLoader,
  IconPlayerPause,
  IconPlayerPlay,
  IconRefreshAlert,
  IconX,
} from "@tabler/icons-react";

import { Button } from "@workspace/ui/components/button";
import { Progress } from "@workspace/ui/components/progress";
import { useUploadQueue } from "@/lib/stores/upload-queue";
import type { UploadJob, UploadStatus } from "@/lib/upload/types";

interface UploadGroupRowProps {
  groupId: string;
  label: string;
  jobs: UploadJob[];
  compact?: boolean;
}

/**
 * Aggregate "one row per logical upload" view.
 *
 * Stable display:
 *   line 1: icon + title + cancel/retry button
 *   line 2: counter ("12 / 50 files" or status text)
 *   line 3: progress bar + percentage (when uploading or paused)
 *
 * Special case — "interrupted" jobs (restored from IDB after a page refresh):
 * the dialog that started the upload is gone, so even if the bytes resumed
 * the post-upload server action (createImagingStudy / createDocuments) can't
 * run. We display "Upload interrupted — please re-upload" with no Resume so
 * the user doesn't get a false success.
 */
export function UploadGroupRow({ label, jobs, compact = false }: UploadGroupRowProps) {
  const cancel = useUploadQueue((s) => s.cancel);
  const retry = useUploadQueue((s) => s.retry);
  const resume = useUploadQueue((s) => s.resume);

  const completedJobs = jobs.filter((j) => j.status === "completed");
  const failedJobs = jobs.filter((j) => j.status === "failed");
  const completedBytes = jobs.reduce((sum, j) => sum + j.uploaded, 0);
  const queuedBytes = jobs.reduce((sum, j) => sum + j.fileSize, 0);
  const interrupted = jobs.some((j) => j.interrupted);

  const expectedBytes = Math.max(
    queuedBytes,
    ...jobs.map((j) => j.groupExpectedBytes ?? 0),
  );
  const expectedFiles = Math.max(
    jobs.length,
    ...jobs.map((j) => j.groupExpectedFiles ?? 0),
  );

  const completedFilesCount = completedJobs.length;
  const pct = expectedBytes > 0 ? Math.round((completedBytes / expectedBytes) * 100) : 0;

  let status: UploadStatus = "pending";
  if (jobs.some((j) => j.status === "uploading")) status = "uploading";
  else if (failedJobs.length > 0) status = "failed";
  else if (completedFilesCount === expectedFiles) status = "completed";
  else if (jobs.some((j) => j.status === "paused")) status = "paused";

  // DICOM scans bring in dozens to thousands of *image slices* per study;
  // calling them "files" feels wrong next to the review screen which
  // says "1684 images". For imaging-bucket groups we use "images";
  // everything else stays "files".
  const isImaging = jobs.some((j) => j.bucket === "imaging");
  const unit = isImaging ? "images" : "files";

  let icon: React.ReactNode;
  let counter: string;
  if (interrupted && status !== "completed") {
    icon = <IconRefreshAlert className="h-4 w-4 text-amber-500" />;
    counter = "Upload interrupted — please re-upload from the dialog";
  } else {
    switch (status) {
      case "uploading":
        icon = <IconLoader className="h-4 w-4 animate-spin text-blue-500" />;
        counter = `${completedFilesCount} / ${expectedFiles} ${unit}`;
        break;
      case "completed":
        icon = <IconCircleCheck className="h-4 w-4 text-green-500" />;
        counter = `Done · ${expectedFiles} ${unit}`;
        break;
      case "failed":
        icon = <IconAlertCircle className="h-4 w-4 text-red-500" />;
        counter = `${failedJobs.length} failed · ${completedFilesCount} / ${expectedFiles} ${unit}`;
        break;
      case "paused":
        icon = <IconPlayerPause className="h-4 w-4 text-amber-500" />;
        counter = `Paused · ${completedFilesCount} / ${expectedFiles} ${unit}`;
        break;
      default:
        icon = <IconLoader className="h-4 w-4 text-muted-foreground" />;
        counter = `Queued · ${expectedFiles} ${unit}`;
    }
  }

  const cancelAll = () => {
    for (const j of jobs) void cancel(j.id);
  };
  const retryAll = () => {
    for (const j of jobs) if (j.status === "failed") retry(j.id);
  };
  const resumeAll = () => {
    for (const j of jobs) if (j.status === "paused") resume(j.id);
  };

  // Only show the progress bar when there's meaningful in-flight progress.
  // Interrupted groups: don't show — it would imply forward motion that isn't
  // happening.
  const showBar =
    !interrupted && (status === "uploading" || status === "paused" || status === "failed");

  return (
    <div className={compact ? "py-1.5" : "py-2"}>
      <div className="flex items-center gap-2">
        {icon}
        <div className="flex-1 min-w-0 text-sm font-medium truncate" title={label}>
          {label}
        </div>
        <div className="flex items-center gap-1">
          {/* Resume only makes sense for non-interrupted same-session pauses.
              After refresh, paused == interrupted and we don't show it. */}
          {!interrupted && status === "paused" && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={resumeAll}
              aria-label="Resume"
            >
              <IconPlayerPlay className="h-3.5 w-3.5" />
            </Button>
          )}
          {!interrupted && status === "failed" && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={retryAll}
            >
              Retry
            </Button>
          )}
          {status !== "completed" && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={cancelAll}
              aria-label={interrupted ? "Dismiss" : "Cancel"}
            >
              <IconX className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
      <div className="text-xs text-muted-foreground mt-0.5">{counter}</div>
      {showBar && (
        <div className="mt-1 flex items-center gap-2">
          <Progress value={pct} className="h-1 flex-1" />
          <span className="text-xs text-muted-foreground tabular-nums w-9 text-end">
            {pct}%
          </span>
        </div>
      )}
    </div>
  );
}
