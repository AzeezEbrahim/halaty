"use client";

import * as React from "react";
import { IconCloudUpload, IconX } from "@tabler/icons-react";

import { Button } from "@workspace/ui/components/button";
import { useUploadQueue } from "@/lib/stores/upload-queue";

/**
 * One-time banner shown when the upload queue hydrates jobs that were
 * mid-flight in a previous tab/session. They land in `paused` status (the
 * `hydrate` action in the store coerces any `uploading` to `paused` so the
 * user gets to choose).
 *
 * Mounted alongside <UploadToast> in the dashboard layout so it appears
 * regardless of which page the user lands on after refresh/reopen.
 */
export function ResumeUploadsBanner() {
  const jobs = useUploadQueue((s) => s.jobs);
  const hydrated = useUploadQueue((s) => s.hydrated);
  const resume = useUploadQueue((s) => s.resume);
  const cancel = useUploadQueue((s) => s.cancel);
  const [dismissed, setDismissed] = React.useState(false);

  const paused = React.useMemo(
    () => jobs.filter((j) => j.status === "paused"),
    [jobs],
  );

  if (!hydrated || dismissed || paused.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-4 mt-3 flex items-center gap-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm dark:border-amber-700 dark:bg-amber-950"
    >
      <IconCloudUpload className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="flex-1">
        You have {paused.length} paused upload{paused.length === 1 ? "" : "s"}{" "}
        from a previous session.
      </div>
      <Button
        size="sm"
        variant="default"
        className="h-7"
        onClick={() => paused.forEach((j) => resume(j.id))}
      >
        Resume all
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-7"
        onClick={() => {
          paused.forEach((j) => void cancel(j.id));
          setDismissed(true);
        }}
      >
        Discard
      </Button>
      <button
        type="button"
        aria-label="Dismiss"
        className="rounded p-1 text-muted-foreground hover:bg-amber-100 dark:hover:bg-amber-900"
        onClick={() => setDismissed(true)}
      >
        <IconX className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
