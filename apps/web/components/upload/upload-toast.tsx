"use client";

import * as React from "react";
import { IconChevronDown, IconChevronUp, IconCloudUpload } from "@tabler/icons-react";

import { Button } from "@workspace/ui/components/button";
import { useUploadQueue } from "@/lib/stores/upload-queue";
import type { UploadJob } from "@/lib/upload/types";

import { UploadJobRow } from "./upload-job-row";
import { UploadGroupRow } from "./upload-group-row";

interface JobGroup {
  /** `groupId` if grouped, otherwise the job's own id (singleton group). */
  key: string;
  /** Stable display label — `groupLabel` for grouped, filename for singletons. */
  label: string;
  jobs: UploadJob[];
}

/**
 * Collapse the flat job list into renderable groups. Jobs that share a
 * `groupId` become a single aggregated row; jobs without one render as
 * before (one row per file).
 *
 * Order is "most recent group first" — defined by the latest createdAt
 * among the group's jobs, so a fresh study upload jumps to the top.
 */
function groupJobs(jobs: UploadJob[]): JobGroup[] {
  const map = new Map<string, JobGroup>();
  for (const job of jobs) {
    const key = job.groupId ?? job.id;
    const existing = map.get(key);
    if (existing) {
      existing.jobs.push(job);
    } else {
      map.set(key, {
        key,
        label: job.groupLabel ?? job.fileName,
        jobs: [job],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    const aMax = Math.max(...a.jobs.map((j) => j.createdAt));
    const bMax = Math.max(...b.jobs.map((j) => j.createdAt));
    return bMax - aMax;
  });
}

function renderGroup(g: JobGroup, opts: { compact?: boolean } = {}) {
  if (g.jobs.length > 1 || g.jobs[0]?.groupId) {
    return (
      <UploadGroupRow
        key={g.key}
        groupId={g.key}
        label={g.label}
        jobs={g.jobs}
        compact={opts.compact}
      />
    );
  }
  return <UploadJobRow key={g.key} job={g.jobs[0]!} compact={opts.compact} />;
}

/**
 * Floating bottom-right widget that's always visible while there are uploads
 * in progress (or recently completed). Mounted once at the dashboard layout
 * level, persists across navigation.
 *
 * Collapsed state: shows the most active group + "+N more" hint.
 * Expanded: scrollable list of all groups.
 */
export function UploadToast() {
  const jobs = useUploadQueue((s) => s.jobs);
  const hydrate = useUploadQueue((s) => s.hydrate);
  const [expanded, setExpanded] = React.useState(false);

  React.useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (jobs.length === 0) return null;

  const groups = groupJobs(jobs);
  // Pick the first group with any uploading job; fall back to first group.
  const active =
    groups.find((g) => g.jobs.some((j) => j.status === "uploading")) ?? groups[0]!;
  const remaining = groups.length - 1;
  const collapsible = groups.length > 1;
  const isExpanded = expanded && collapsible;

  const headerStatus = active.jobs.some((j) => j.status === "uploading")
    ? "Uploading"
    : active.jobs.some((j) => j.status === "paused")
      ? "Uploads paused"
      : "Uploads";

  // For the collapsed-header counter use group counts, not raw file counts —
  // matches the user's mental model ("uploaded 1 study", not "uploaded 185 files").
  const completedGroups = groups.filter((g) =>
    g.jobs.every((j) => j.status === "completed"),
  ).length;

  return (
    <div
      className="fixed bottom-4 end-4 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-lg border bg-background shadow-lg"
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-muted/50 rounded-t-lg disabled:cursor-default disabled:hover:bg-transparent"
        onClick={() => collapsible && setExpanded((v) => !v)}
        disabled={!collapsible}
      >
        <IconCloudUpload className="h-4 w-4 text-muted-foreground" />
        <div className="flex-1 text-sm font-medium">
          {headerStatus}
          {groups.length > 1 && (
            <span className="ms-1 text-xs text-muted-foreground">
              ({completedGroups}/{groups.length})
            </span>
          )}
        </div>
        {collapsible &&
          (isExpanded ? (
            <IconChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <IconChevronUp className="h-4 w-4 text-muted-foreground" />
          ))}
      </button>

      {!isExpanded && (
        <div className="px-3 pb-2">
          {renderGroup(active, { compact: true })}
          {remaining > 0 && (
            <div className="text-xs text-muted-foreground mt-1">
              + {remaining} more
            </div>
          )}
        </div>
      )}

      {isExpanded && (
        <>
          <div className="max-h-72 overflow-y-auto px-3 pb-2 space-y-1">
            {groups.map((g) => renderGroup(g))}
          </div>
          <ClearCompletedFooter />
        </>
      )}
    </div>
  );
}

function ClearCompletedFooter() {
  const completedCount = useUploadQueue(
    (s) => s.jobs.filter((j) => j.status === "completed").length,
  );
  const clear = useUploadQueue((s) => s.clearCompleted);
  if (completedCount === 0) return null;
  return (
    <div className="border-t px-3 py-1.5">
      <Button
        variant="ghost"
        size="sm"
        className="h-7 w-full text-xs"
        onClick={() => void clear()}
      >
        Clear {completedCount} completed
      </Button>
    </div>
  );
}
