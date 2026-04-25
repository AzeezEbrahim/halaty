/**
 * Types for the in-app background upload queue.
 *
 * Each `UploadJob` represents one file being uploaded via TUS to Supabase
 * Storage. Jobs persist to IndexedDB so a page refresh can resume them.
 * After successful upload, the queue calls `onComplete` so the original
 * caller can trigger any follow-up server action (e.g. createDocuments).
 */

export type UploadStatus =
  | "pending"
  | "uploading"
  | "paused"
  | "completed"
  | "failed";

export interface UploadJob {
  /** Stable UUID assigned at enqueue time. */
  id: string;
  /** Supabase Storage bucket name. */
  bucket: string;
  /** Object path inside the bucket (RLS depends on first segment matching auth.uid()). */
  path: string;
  /**
   * The actual File. File extends Blob, so it's structured-cloneable into
   * IndexedDB without serialization. On reload we read it back and feed to TUS.
   */
  file: File;
  /** Convenience copy of file.name for display. */
  fileName: string;
  /** Convenience copy of file.size for progress percentages. */
  fileSize: number;
  /** Current state of the job. */
  status: UploadStatus;
  /** Bytes successfully uploaded so far. */
  uploaded: number;
  /** Convenience: uploaded / fileSize, clamped to [0, 1]. */
  progress: number;
  /** Last error message if status === 'failed'. */
  error?: string;
  /**
   * TUS server URL once the resumable upload has been created. Persisted so
   * `tus-js-client` can resume the same upload after a page refresh.
   */
  tusUrl?: string;
  /**
   * Caller-provided arbitrary metadata. The queue does NOT introspect this;
   * the consumer reads it inside `onComplete` to know what kind of follow-up
   * action to fire (createDocuments, createImagingInstance, etc.).
   */
  metadata: Record<string, unknown>;
  /** Epoch ms when the job was enqueued. */
  createdAt: number;
  /**
   * Optional logical group id. Many small files (e.g. a 185-file DICOM study)
   * can share the same `groupId`; the toast aggregates them into a single
   * row showing combined progress. Purely a UI concern — the queue still
   * schedules per-file.
   */
  groupId?: string;
  /** Human-readable label for the group, e.g. the DICOM study title. */
  groupLabel?: string;
  /**
   * Expected file count for the whole group, told upfront by the caller.
   * The dialog enqueues files one at a time (sequential `await`), so without
   * this hint the queue has no way to know about future files and the toast
   * progress sits at ~99% (always uploadedSoFar / enqueuedSoFar). The toast
   * uses the max-seen value across the group as the denominator.
   */
  groupExpectedFiles?: number;
  /** Same idea for bytes — total expected bytes across the whole group. */
  groupExpectedBytes?: number;
  /**
   * True when this job was restored from IDB on a fresh page load (the
   * previous session's React tree died, so the dialog's post-upload action —
   * `createImagingStudy`, `createDocuments`, etc. — can't run any more).
   * The TUS bytes COULD resume, but without the post-action the upload would
   * leave a storage orphan and no DB row, which is worse than nothing. So we
   * present it as "Interrupted — please re-upload" instead of pretending it's
   * a normal pause.
   */
  interrupted?: boolean;
}

/**
 * Parameters for `useUploadQueue.getState().add(...)`. Status / progress /
 * createdAt / id are filled by the queue.
 */
export interface EnqueueParams {
  bucket: string;
  path: string;
  file: File;
  metadata?: Record<string, unknown>;
  /**
   * Fires once after the file has fully uploaded. Use this to run the server
   * action that records the DB row pointing at the uploaded object. Errors
   * thrown here mark the job as failed (so the user can retry).
   */
  onComplete?: (result: { path: string; bucket: string }) => Promise<void> | void;
  /** See `UploadJob.groupId`. */
  groupId?: string;
  groupLabel?: string;
  groupExpectedFiles?: number;
  groupExpectedBytes?: number;
  /**
   * Fires on each progress update from the TUS uploader. Useful for legacy
   * dialogs that still render their own per-file progress bar inline. The
   * global UploadToast already shows progress without this.
   */
  onProgress?: (uploadedBytes: number, totalBytes: number) => void;
}
