/**
 * In-app background upload queue.
 *
 * Responsibilities:
 *   - Hold UploadJob records and their TUS handles in memory.
 *   - Limit how many uploads are active at once (`MAX_CONCURRENT`).
 *   - Persist every job to IndexedDB after each state change so a refresh
 *     can resume in-flight uploads.
 *   - Surface live progress to subscribers (e.g. <UploadToast>).
 *
 * Lifecycle of one job:
 *   pending → uploading → completed (then removed from store after a delay)
 *                       ↘ failed
 *                       ↘ paused (manual)  → resume → uploading
 */

"use client";

import { create } from "zustand";

import { startDirectUpload } from "@/lib/upload/direct-uploader";
import { startTusUpload, type RunningUpload } from "@/lib/upload/tus-uploader";
import {
  deleteJob as persistDelete,
  loadAllJobs,
  persistJob,
} from "@/lib/upload/persistence";
import type {
  EnqueueParams,
  UploadJob,
  UploadStatus,
} from "@/lib/upload/types";

const MAX_CONCURRENT = 3;
const COMPLETED_LINGER_MS = 4_000; // remove successful jobs from UI after 4s

// Files at or below this size go through a single-PUT direct upload —
// way faster than TUS (1 round trip vs 3) for the typical small DICOM
// slice or document. Above the threshold we keep TUS so the upload
// stays resumable across network drops on big images / videos.
const DIRECT_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

// Non-serializable per-job state stays here, NOT in IDB / Zustand store.
const RUNNING: Map<string, RunningUpload> = new Map();
const ON_COMPLETE: Map<
  string,
  (result: { path: string; bucket: string }) => Promise<void> | void
> = new Map();
const ON_PROGRESS: Map<
  string,
  (uploadedBytes: number, totalBytes: number) => void
> = new Map();

interface UploadQueueState {
  jobs: UploadJob[];
  hydrated: boolean;
  /** Hydrate from IndexedDB on first mount of the consuming page. */
  hydrate: () => Promise<void>;
  /** Enqueue a new file for upload. Returns the job id. */
  add: (params: EnqueueParams) => string;
  /** Resume a paused/uploading job — restarts its TUS uploader. */
  resume: (id: string) => void;
  /** Pause a running job (keeps server state for later resume). */
  pause: (id: string) => Promise<void>;
  /** Cancel a job — abort and remove from store + IDB. */
  cancel: (id: string) => Promise<void>;
  /** Retry a failed job from current offset. */
  retry: (id: string) => void;
  /** Remove all completed jobs from the UI. */
  clearCompleted: () => Promise<void>;
}

function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function patch(
  set: (fn: (s: UploadQueueState) => Partial<UploadQueueState>) => void,
  id: string,
  changes: Partial<UploadJob>,
) {
  set((s) => ({
    jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...changes } : j)),
  }));
}

export const useUploadQueue = create<UploadQueueState>()((set, get) => ({
  jobs: [],
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const stored = await loadAllJobs();
      // Anything that was uploading when the tab closed becomes "paused" so
      // the user can decide whether to resume.
      // Anything in IDB is from a previous session whose React tree died,
      // so even if the upload bytes could resume (TUS supports it), the
      // dialog's post-upload action (createImagingStudy, createDocuments)
      // can't fire — that closure is gone. Mark all restored jobs as
      // `interrupted` so the UI offers re-upload, not a fake resume.
      let restored = stored.map((j) => ({
        ...j,
        status:
          j.status === "uploading" ? ("paused" as UploadStatus) : j.status,
        interrupted: true,
      }));

      // Recalibrate group totals. Completed jobs are persistDelete'd from
      // IDB on success, so a group that finished N of M files only has
      // (M - N) jobs in storage. Without recalibrating, the toast would
      // forever read "0 / M" and the cleanup would never fire (it waits
      // for `settled >= groupExpectedFiles`). Set the new expectation to
      // what we actually have.
      const groupCount = new Map<string, number>();
      for (const j of restored) {
        if (j.groupId) {
          groupCount.set(j.groupId, (groupCount.get(j.groupId) ?? 0) + 1);
        }
      }
      restored = restored.map((j) => {
        if (!j.groupId) return j;
        const actual = groupCount.get(j.groupId) ?? 1;
        if (j.groupExpectedFiles && j.groupExpectedFiles !== actual) {
          // Drop bytes too — we have no way to know the bytes for the
          // completed-and-gone jobs, and a wrong denominator is worse than
          // none.
          return { ...j, groupExpectedFiles: actual, groupExpectedBytes: undefined };
        }
        return j;
      });

      set(() => ({ jobs: restored, hydrated: true }));
    } catch (err) {
      console.error("[upload-queue] hydrate failed:", err);
      set(() => ({ hydrated: true }));
    }
  },

  add: (params) => {
    const id = uuid();
    const job: UploadJob = {
      id,
      bucket: params.bucket,
      path: params.path,
      file: params.file,
      fileName: params.file.name,
      fileSize: params.file.size,
      status: "pending",
      uploaded: 0,
      progress: 0,
      metadata: params.metadata ?? {},
      createdAt: Date.now(),
      groupId: params.groupId,
      groupLabel: params.groupLabel,
      groupExpectedFiles: params.groupExpectedFiles,
      groupExpectedBytes: params.groupExpectedBytes,
    };
    if (params.onComplete) ON_COMPLETE.set(id, params.onComplete);
    if (params.onProgress) ON_PROGRESS.set(id, params.onProgress);
    set((s) => ({ jobs: [...s.jobs, job] }));
    void persistJob(job);
    tick();
    return id;
  },

  resume: (id) => {
    const job = get().jobs.find((j) => j.id === id);
    if (!job) return;
    if (job.status === "uploading") return;
    // Defensive: drop any stale RUNNING entry. After hydrate the module's
    // RUNNING map is fresh-empty so this is a no-op; for in-session resumes
    // pause() already cleaned it up. But if anything ever desyncs, the
    // `if (RUNNING.has(id)) return` guard in startJob would silently leave
    // the job stuck in "pending" forever — this prevents that.
    RUNNING.delete(id);
    patch(set, id, { status: "pending", error: undefined });
    void persistJob({ ...job, status: "pending", error: undefined });
    tick();
  },

  pause: async (id) => {
    const handle = RUNNING.get(id);
    if (handle) {
      await handle.abort();
      RUNNING.delete(id);
    }
    const job = get().jobs.find((j) => j.id === id);
    if (job) {
      patch(set, id, { status: "paused" });
      void persistJob({ ...job, status: "paused" });
    }
    tick();
  },

  cancel: async (id) => {
    const handle = RUNNING.get(id);
    if (handle) {
      await handle.abort();
      RUNNING.delete(id);
    }
    ON_COMPLETE.delete(id);
    ON_PROGRESS.delete(id);
    set((s) => ({ jobs: s.jobs.filter((j) => j.id !== id) }));
    void persistDelete(id);
    tick();
  },

  retry: (id) => {
    const job = get().jobs.find((j) => j.id === id);
    if (!job) return;
    patch(set, id, { status: "pending", error: undefined });
    void persistJob({ ...job, status: "pending", error: undefined });
    tick();
  },

  clearCompleted: async () => {
    const completed = get().jobs.filter((j) => j.status === "completed");
    set((s) => ({ jobs: s.jobs.filter((j) => j.status !== "completed") }));
    await Promise.all(completed.map((j) => persistDelete(j.id)));
  },
}));

/**
 * Look at the queue and start the next pending job(s) up to MAX_CONCURRENT.
 * Called after every state change. Idempotent.
 */
function tick() {
  const { jobs } = useUploadQueue.getState();
  const activeCount = jobs.filter((j) => j.status === "uploading").length;
  if (activeCount >= MAX_CONCURRENT) return;
  const slotsAvailable = MAX_CONCURRENT - activeCount;
  const next = jobs.filter((j) => j.status === "pending").slice(0, slotsAvailable);
  for (const job of next) startJob(job.id);
}

function startJob(id: string) {
  const job = useUploadQueue.getState().jobs.find((j) => j.id === id);
  if (!job) return;
  if (RUNNING.has(id)) return; // already running

  const set = useUploadQueue.setState;
  patch(set, id, { status: "uploading", error: undefined });
  void persistJob({ ...job, status: "uploading" });

  // Closure-captured throttle for IDB writes — was previously read off the
  // stale `job` snapshot, which is captured-at-start and never updates, so
  // the "every 5%" guard was effectively "every progress event". That made
  // IDB structured-clone the full File on every chunk callback (dozens of
  // times per second on a 100MB file) and froze the page.
  let lastPersistedPctBucket = 0;
  // Hybrid uploader: small files skip TUS's 3-roundtrip handshake and
  // upload via a single PUT, which is ~5× faster on the typical small
  // DICOM slice. Large files keep TUS so a network drop mid-upload can
  // resume from where it stopped instead of starting over.
  const useDirect =
    job.fileSize <= DIRECT_UPLOAD_MAX_BYTES && !job.tusUrl;
  const startUpload = useDirect ? startDirectUpload : startTusUpload;
  startUpload({
    bucket: job.bucket,
    path: job.path,
    file: job.file,
    resumeUrl: job.tusUrl,
    onProgress: (uploaded, total) => {
      const progress = total > 0 ? Math.min(uploaded / total, 1) : 0;
      patch(set, id, { uploaded, progress });
      ON_PROGRESS.get(id)?.(uploaded, total);
      const nowBucket = Math.floor(progress * 20); // 5% buckets
      if (nowBucket !== lastPersistedPctBucket) {
        lastPersistedPctBucket = nowBucket;
        const current = useUploadQueue
          .getState()
          .jobs.find((j) => j.id === id);
        if (current) void persistJob(current);
      }
    },
    onSuccess: async (uploadUrl) => {
      RUNNING.delete(id);
      ON_PROGRESS.delete(id);
      patch(set, id, {
        status: "completed",
        progress: 1,
        uploaded: job.fileSize,
        tusUrl: uploadUrl,
      });
      void persistDelete(id); // no need to keep completed jobs in IDB

      // Fire user callback (DB row creation, etc.).
      const cb = ON_COMPLETE.get(id);
      ON_COMPLETE.delete(id);
      if (cb) {
        try {
          await cb({ path: job.path, bucket: job.bucket });
        } catch (err) {
          console.error("[upload-queue] onComplete failed:", err);
          patch(set, id, {
            status: "failed",
            error: err instanceof Error ? err.message : String(err),
          });
          void persistJob({
            ...useUploadQueue.getState().jobs.find((j) => j.id === id)!,
          });
          tick();
          return;
        }
      }

      // Cleanup:
      //   - Singleton (no groupId): auto-clear after the linger so the user
      //     sees the success state briefly then the row disappears.
      //   - Grouped: keep completed jobs around so the row's totals don't
      //     shrink as files finish (otherwise the % sits at ~99% and the row
      //     visually thrashes). Auto-clear the whole group only once we've
      //     actually settled `groupExpectedFiles` jobs AND every other group
      //     in the toast is also settled. Cleaning a single group mid-batch
      //     when sibling groups are still uploading made the header counter
      //     read "0/5 → 0/4 → 0/3" because the denominator (groups.length)
      //     shrank as groups disappeared.
      if (!job.groupId) {
        setTimeout(() => {
          useUploadQueue.setState((s) => ({
            jobs: s.jobs.filter((j) => j.id !== id),
          }));
        }, COMPLETED_LINGER_MS);
      } else {
        const gid = job.groupId;
        const groupJobs = useUploadQueue
          .getState()
          .jobs.filter((j) => j.groupId === gid);
        const expectedFiles = Math.max(
          ...groupJobs.map((j) => j.groupExpectedFiles ?? 0),
        );
        // No expected total → can't safely auto-clean (would clear mid-batch).
        // Such groups stay until the user clicks "Clear N completed".
        if (expectedFiles > 0) {
          const settledCount = groupJobs.filter(
            (j) => j.status === "completed" || j.status === "failed",
          ).length;
          if (settledCount >= expectedFiles) {
            setTimeout(() => {
              // Re-check at fire time in case new jobs joined during the linger.
              const allJobs = useUploadQueue.getState().jobs;
              const now = allJobs.filter((j) => j.groupId === gid);
              const nowExpected = Math.max(
                ...now.map((j) => j.groupExpectedFiles ?? 0),
              );
              const nowSettled = now.filter(
                (j) => j.status === "completed" || j.status === "failed",
              ).length;
              if (!(nowExpected > 0 && nowSettled >= nowExpected)) return;

              // Hold the cleanup until every sibling group has also fully
              // settled. Otherwise removing this group while siblings are
              // still uploading collapses the toast denominator.
              const siblingsActive = allJobs.some((j) => {
                if (j.groupId === gid) return false;
                if (!j.groupId) return false;
                return j.status === "uploading" || j.status === "pending";
              });
              if (siblingsActive) return;

              // All groups in the toast are settled — drop every grouped
              // job that's done, in one batch, so the user sees a stable
              // counter right up to "5/5" before the toast clears.
              useUploadQueue.setState((s) => ({
                jobs: s.jobs.filter((j) => {
                  if (!j.groupId) return true;
                  const settled =
                    j.status === "completed" || j.status === "failed";
                  return !settled;
                }),
              }));
            }, COMPLETED_LINGER_MS);
          }
        }
      }
      tick();
    },
    onError: (err) => {
      RUNNING.delete(id);
      patch(set, id, { status: "failed", error: err.message });
      const current = useUploadQueue.getState().jobs.find((j) => j.id === id);
      if (current) void persistJob(current);
      tick();
    },
  })
    .then((handle) => {
      RUNNING.set(id, handle);
      // capture the TUS URL once it's known so we can resume after refresh
      const url = handle.url();
      if (url) {
        patch(set, id, { tusUrl: url });
        const current = useUploadQueue.getState().jobs.find((j) => j.id === id);
        if (current) void persistJob(current);
      }
    })
    .catch((err) => {
      patch(set, id, {
        status: "failed",
        error: err instanceof Error ? err.message : String(err),
      });
      const current = useUploadQueue.getState().jobs.find((j) => j.id === id);
      if (current) void persistJob(current);
      tick();
    });
}
